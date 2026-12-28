import CryptoKit
import Foundation

enum WebPushError: Error {
  case malformedMessage
}

/**
 An encrypted Web Push message, as the push relay passes it on.

 Mastodon 4.4 and later send the published standard, `aes128gcm` (RFC 8291).
 Older servers send an earlier draft, `aesgcm`. The steps here are the same as
 in push-relay/test/webpush.js, which has tests against the standard's example.
 */
struct WebPushMessage {
  private enum Encoding: String {
    case aes128gcm
    case aesgcm
  }

  private let encoding: Encoding
  private let payload: Data
  /// Only for aesgcm. aes128gcm carries both of these inside the payload.
  private let senderKey: Data?
  private let salt: Data?

  init?(_ data: [String: Any]) {
    guard
      let name = data["encoding"] as? String,
      let encoding = Encoding(rawValue: name),
      let payload = (data["payload"] as? String).flatMap(Data.init(base64URL:))
    else { return nil }

    self.encoding = encoding
    self.payload = payload
    self.senderKey = (data["senderKey"] as? String).flatMap(Data.init(base64URL:))
    self.salt = (data["salt"] as? String).flatMap(Data.init(base64URL:))
  }

  func decrypt(privateKey: P256.KeyAgreement.PrivateKey, auth: Data) throws -> Data {
    switch encoding {
    case .aes128gcm: return try decryptStandard(privateKey: privateKey, auth: auth)
    case .aesgcm: return try decryptLegacy(privateKey: privateKey, auth: auth)
    }
  }

  private func decryptStandard(privateKey: P256.KeyAgreement.PrivateKey, auth: Data) throws -> Data {
    // Salt (16 bytes), record size (4), key length (1), sender's key, then the
    // encrypted text.
    let bytes = [UInt8](payload)
    guard bytes.count > 21 else { throw WebPushError.malformedMessage }
    let textStart = 21 + Int(bytes[20])
    guard bytes.count > textStart else { throw WebPushError.malformedMessage }

    let salt = Data(bytes[0..<16])
    let senderKey = Data(bytes[21..<textStart])
    let receiverKey = privateKey.publicKey.x963Representation

    let shared = try Self.sharedSecret(privateKey, senderKey)
    let secret = Self.derive(shared, salt: auth, info: Data("WebPush: info\0".utf8) + receiverKey + senderKey, count: 32)
    let padded = try Self.open(
      Data(bytes[textStart...]),
      key: Self.derive(secret, salt: salt, info: Data("Content-Encoding: aes128gcm\0".utf8), count: 16),
      nonce: Self.derive(secret, salt: salt, info: Data("Content-Encoding: nonce\0".utf8), count: 12)
    )

    // The text, then a 2, then any number of zeros.
    guard let end = padded.lastIndex(where: { $0 != 0 }), padded[end] == 2 else {
      throw WebPushError.malformedMessage
    }
    return Data(padded[..<end])
  }

  private func decryptLegacy(privateKey: P256.KeyAgreement.PrivateKey, auth: Data) throws -> Data {
    guard let senderKey, let salt else { throw WebPushError.malformedMessage }
    let receiverKey = privateKey.publicKey.x963Representation

    var context = Data("P-256\0".utf8)
    for key in [receiverKey, senderKey] {
      context.append(Self.uint16(key.count))
      context.append(key)
    }

    let shared = try Self.sharedSecret(privateKey, senderKey)
    let secret = Self.derive(shared, salt: auth, info: Data("Content-Encoding: auth\0".utf8), count: 32)
    let padded = [UInt8](try Self.open(
      payload,
      key: Self.derive(secret, salt: salt, info: Data("Content-Encoding: aesgcm\0".utf8) + context, count: 16),
      nonce: Self.derive(secret, salt: salt, info: Data("Content-Encoding: nonce\0".utf8) + context, count: 12)
    ))

    // The amount of padding, the padding, then the text.
    guard padded.count >= 2 else { throw WebPushError.malformedMessage }
    let textStart = 2 + Int(padded[0]) * 256 + Int(padded[1])
    guard padded.count >= textStart else { throw WebPushError.malformedMessage }
    return Data(padded[textStart...])
  }

  private static func sharedSecret(_ privateKey: P256.KeyAgreement.PrivateKey, _ senderKey: Data) throws -> SymmetricKey {
    let publicKey = try P256.KeyAgreement.PublicKey(x963Representation: senderKey)
    let shared = try privateKey.sharedSecretFromKeyAgreement(with: publicKey)
    return shared.withUnsafeBytes { SymmetricKey(data: Data($0)) }
  }

  private static func derive(_ secret: SymmetricKey, salt: Data, info: Data, count: Int) -> SymmetricKey {
    return HKDF<SHA256>.deriveKey(inputKeyMaterial: secret, salt: salt, info: info, outputByteCount: count)
  }

  private static func open(_ sealed: Data, key: SymmetricKey, nonce: SymmetricKey) throws -> Data {
    let tagLength = 16
    guard sealed.count > tagLength else { throw WebPushError.malformedMessage }
    let box = try AES.GCM.SealedBox(
      nonce: AES.GCM.Nonce(data: nonce.withUnsafeBytes { Data($0) }),
      ciphertext: Data(sealed.dropLast(tagLength)),
      tag: Data(sealed.suffix(tagLength))
    )
    return try AES.GCM.open(box, using: key)
  }

  private static func uint16(_ value: Int) -> Data {
    return Data([UInt8(value >> 8), UInt8(value & 0xff)])
  }
}

extension Data {
  init?(base64URL string: String) {
    var base64 = string
      .replacingOccurrences(of: "-", with: "+")
      .replacingOccurrences(of: "_", with: "/")
    base64 += String(repeating: "=", count: (4 - base64.count % 4) % 4)
    self.init(base64Encoded: base64)
  }
}
