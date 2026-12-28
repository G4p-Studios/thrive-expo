import CryptoKit
import Foundation
import Security

/**
 The decryption key, read from the keychain. Thrive itself creates and saves it,
 in modules/push-keys/ios/PushKeysModule.swift, which has to agree with this on
 the names used here.
 */
struct PushSecret {
  let privateKey: P256.KeyAgreement.PrivateKey
  let auth: Data
  let playsSound: Bool

  private struct Stored: Decodable {
    let privateKey: Data
    let auth: Data
    let sound: Bool
  }

  static func load() -> PushSecret? {
    guard let group = Bundle.main.object(forInfoDictionaryKey: "ThrivePushKeychainGroup") as? String else {
      return nil
    }

    let query: [CFString: Any] = [
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: "thrive-push",
      kSecAttrAccount: "keys",
      kSecAttrAccessGroup: group,
      kSecReturnData: true,
      kSecMatchLimit: kSecMatchLimitOne
    ]
    var result: CFTypeRef?
    guard
      SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
      let data = result as? Data,
      let stored = try? JSONDecoder().decode(Stored.self, from: data),
      let privateKey = try? P256.KeyAgreement.PrivateKey(rawRepresentation: stored.privateKey)
    else { return nil }

    return PushSecret(privateKey: privateKey, auth: stored.auth, playsSound: stored.sound)
  }
}
