import CryptoKit
import ExpoModulesCore
import Security

/**
 Creates the keys a Mastodon server encrypts notifications to.

 The private key never reaches JavaScript or leaves the phone. It is kept in a
 keychain group that only Thrive and its notification extension can open.
 targets/push/PushSecret.swift reads it, and has to agree with this on the names
 and the format used here.
 */
public class PushKeysModule: Module {
  private struct Stored: Codable {
    let privateKey: Data
    let auth: Data
    var sound: Bool
  }

  public func definition() -> ModuleDefinition {
    Name("PushKeys")

    // Returns the public half, creating the keys the first time.
    AsyncFunction("prepare") { (sound: Bool) -> [String: String] in
      let existing = try self.load()
      var keys = existing ?? Stored(
        privateKey: P256.KeyAgreement.PrivateKey().rawRepresentation,
        auth: SymmetricKey(size: .bits128).withUnsafeBytes { Data($0) },
        sound: sound
      )
      if existing == nil || keys.sound != sound {
        keys.sound = sound
        try self.save(keys)
      }

      let privateKey = try P256.KeyAgreement.PrivateKey(rawRepresentation: keys.privateKey)
      return [
        "p256dh": Self.base64URL(privateKey.publicKey.x963Representation),
        "auth": Self.base64URL(keys.auth)
      ]
    }

    // Anything still encrypted to the old keys can no longer be read.
    AsyncFunction("clear") {
      let status = SecItemDelete(try self.query() as CFDictionary)
      guard status == errSecSuccess || status == errSecItemNotFound else {
        throw Self.keychainError(status)
      }
    }
  }

  private func query() throws -> [CFString: Any] {
    guard let group = Bundle.main.object(forInfoDictionaryKey: "ThrivePushKeychainGroup") as? String else {
      throw Exception(name: "PushKeysException", description: "ThrivePushKeychainGroup is missing from Info.plist")
    }
    return [
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: "thrive-push",
      kSecAttrAccount: "keys",
      kSecAttrAccessGroup: group
    ]
  }

  private func load() throws -> Stored? {
    var query = try self.query()
    query[kSecReturnData] = true
    query[kSecMatchLimit] = kSecMatchLimitOne

    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = result as? Data else {
      throw Self.keychainError(status)
    }
    return try? JSONDecoder().decode(Stored.self, from: data)
  }

  private func save(_ keys: Stored) throws {
    let query = try self.query()
    SecItemDelete(query as CFDictionary)

    var item = query
    item[kSecValueData] = try JSONEncoder().encode(keys)
    // Notifications arrive while the phone is locked, so the extension has to be
    // able to read this then.
    item[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    let status = SecItemAdd(item as CFDictionary, nil)
    guard status == errSecSuccess else { throw Self.keychainError(status) }
  }

  private static func keychainError(_ status: OSStatus) -> Exception {
    return Exception(name: "PushKeysException", description: "Keychain error \(status)")
  }

  private static func base64URL(_ data: Data) -> String {
    return data.base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }
}
