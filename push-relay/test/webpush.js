import crypto from 'node:crypto';

/**
 * Web Push encryption, as a Mastodon server does it, and decryption, step for
 * step as targets/push/WebPush.swift does it. Used only by the tests.
 */

const b64 = value => Buffer.from(value, 'base64url');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
// One round of HKDF-Expand is enough: nothing here is longer than 32 bytes.
const expand = (prk, info, length) => hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, length);
const text = value => Buffer.from(value, 'latin1');
const uint16 = value => { const b = Buffer.alloc(2); b.writeUInt16BE(value); return b; };

export function createReceiver(privateKey, auth) {
  const ecdh = crypto.createECDH('prime256v1');
  if (privateKey) ecdh.setPrivateKey(b64(privateKey)); else ecdh.generateKeys();
  return { ecdh, publicKey: ecdh.getPublicKey(), auth: auth ? b64(auth) : crypto.randomBytes(16) };
}

function deriveStandard({ shared, auth, salt, receiverKey, senderKey }) {
  const keyInfo = Buffer.concat([text('WebPush: info\0'), receiverKey, senderKey]);
  const prk = hmac(salt, expand(hmac(auth, shared), keyInfo, 32));
  return {
    key: expand(prk, text('Content-Encoding: aes128gcm\0'), 16),
    nonce: expand(prk, text('Content-Encoding: nonce\0'), 12),
  };
}

function deriveLegacy({ shared, auth, salt, receiverKey, senderKey }) {
  const context = Buffer.concat([text('P-256\0'), uint16(65), receiverKey, uint16(65), senderKey]);
  const prk = hmac(salt, expand(hmac(auth, shared), text('Content-Encoding: auth\0'), 32));
  return {
    key: expand(prk, Buffer.concat([text('Content-Encoding: aesgcm\0'), context]), 16),
    nonce: expand(prk, Buffer.concat([text('Content-Encoding: nonce\0'), context]), 12),
  };
}

function seal({ key, nonce }, plaintext) {
  const cipher = crypto.createCipheriv('aes-128-gcm', key, nonce);
  return Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
}

function open({ key, nonce }, sealed) {
  const decipher = crypto.createDecipheriv('aes-128-gcm', key, nonce);
  decipher.setAuthTag(sealed.subarray(-16));
  return Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
}

export function encrypt(plaintext, receiver, encoding) {
  const sender = crypto.createECDH('prime256v1');
  const senderKey = sender.generateKeys();
  const salt = crypto.randomBytes(16);
  const parts = { shared: sender.computeSecret(receiver.publicKey), auth: receiver.auth, salt, receiverKey: receiver.publicKey, senderKey };

  if (encoding === 'aes128gcm') {
    const header = Buffer.concat([salt, Buffer.from([0, 0, 16, 0, 65]), senderKey]);
    const body = seal(deriveStandard(parts), Buffer.concat([Buffer.from(plaintext), Buffer.from([2])]));
    return { body: Buffer.concat([header, body]), headers: { 'content-encoding': 'aes128gcm' } };
  }
  return {
    body: seal(deriveLegacy(parts), Buffer.concat([uint16(0), Buffer.from(plaintext)])),
    headers: {
      'content-encoding': 'aesgcm',
      'crypto-key': `dh=${senderKey.toString('base64url')};p256ecdsa=${senderKey.toString('base64url')}`,
      encryption: `salt=${salt.toString('base64url')}`,
    },
  };
}

export function decrypt(data, receiver) {
  const payload = b64(data.payload);
  const common = { auth: receiver.auth, receiverKey: receiver.publicKey };

  if (data.encoding === 'aes128gcm') {
    const salt = payload.subarray(0, 16);
    const keyLength = payload[20];
    const senderKey = payload.subarray(21, 21 + keyLength);
    const shared = receiver.ecdh.computeSecret(senderKey);
    const padded = open(deriveStandard({ ...common, shared, salt, senderKey }), payload.subarray(21 + keyLength));
    // The text, then a 2, then any number of zeros.
    let end = padded.length - 1;
    while (end >= 0 && padded[end] === 0) end--;
    if (padded[end] !== 2) throw new Error('Bad padding');
    return padded.subarray(0, end).toString();
  }

  const senderKey = b64(data.senderKey);
  const shared = receiver.ecdh.computeSecret(senderKey);
  const padded = open(deriveLegacy({ ...common, shared, salt: b64(data.salt), senderKey }), payload);
  return padded.subarray(2 + padded.readUInt16BE(0)).toString();
}
