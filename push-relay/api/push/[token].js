/**
 * Receives Web Push messages from a Mastodon server and passes them to Expo's
 * push service, which delivers them to the phone through Apple.
 *
 * The message stays encrypted all the way: only the phone holds the key, so
 * nothing here can read a notification. Nothing is stored either. The phone's
 * push token is in the address it gave its Mastodon server.
 */

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** The part of an Expo push token inside "ExponentPushToken[...]". */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Apple's limit is 4096 bytes for everything, and base64 adds a third. Mastodon
 * shortens post text, so its messages are normally well under 1 KB.
 */
const MAX_ENCRYPTED_BYTES = 2500;

/** Web Push servers may ask for up to four weeks. */
const MAX_TTL_SECONDS = 28 * 24 * 60 * 60;

const reply = (status, headers) => new Response(null, { status, headers });

/** Read one value out of a header such as `dh=abc;p256ecdsa=def`. */
function headerValue(header, name) {
  for (const part of (header ?? '').split(/[;,]/)) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return part.slice(eq + 1).trim().replace(/^"|"$/g, '');
    }
  }
  return undefined;
}

/**
 * What the phone needs to decrypt the message, or undefined if it couldn't.
 * Servers before Mastodon 4.4 use the older aesgcm form, which keeps the salt
 * and the sender's key in headers.
 */
function encryptedData(headers, body) {
  if (body.length === 0 || body.length > MAX_ENCRYPTED_BYTES) return undefined;
  const payload = body.toString('base64url');

  switch (headers.get('content-encoding')) {
    case 'aes128gcm':
      return { encoding: 'aes128gcm', payload };
    case 'aesgcm': {
      const senderKey = headerValue(headers.get('crypto-key'), 'dh');
      const salt = headerValue(headers.get('encryption'), 'salt');
      if (!senderKey || !salt) return undefined;
      return { encoding: 'aesgcm', payload, senderKey, salt };
    }
    default:
      return undefined;
  }
}

export async function POST(request) {
  const token = decodeURIComponent(new URL(request.url).pathname.split('/').pop() ?? '');
  if (!TOKEN_PATTERN.test(token)) return reply(404);

  const body = Buffer.from(await request.arrayBuffer());
  const data = encryptedData(request.headers, body);
  const ttl = Number.parseInt(request.headers.get('ttl') ?? '', 10);

  const message = {
    to: `ExponentPushToken[${token}]`,
    // Replaced on the phone once the message is decrypted. This is what shows
    // if that can't be done.
    title: 'Thrive',
    body: 'You have a new notification',
    sound: 'default',
    priority: 'high',
    ...(Number.isFinite(ttl) ? { ttl: Math.min(Math.max(ttl, 0), MAX_TTL_SECONDS) } : {}),
    // Lets Thrive's notification extension run before anything is shown.
    ...(data ? { data, mutableContent: true } : {}),
  };

  let result;
  try {
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error(`Expo push service answered ${response.status}`);
      return unavailable();
    }
    result = await response.json();
  } catch (error) {
    console.error('Could not reach the Expo push service:', error?.name);
    return unavailable();
  }

  const ticket = Array.isArray(result?.data) ? result.data[0] : result?.data;
  if (ticket?.status === 'ok') return reply(201);

  const reason = ticket?.details?.error;
  console.error('Expo refused the message:', reason ?? 'unknown reason');
  return reason === 'DeviceNotRegistered' ? reply(410) : unavailable();
}

/**
 * Mastodon retries after a 5xx, but takes nearly any 4xx to mean the
 * subscription is dead and deletes it. So 4xx is kept for tokens that really
 * are gone.
 */
function unavailable() {
  return reply(503, { 'Retry-After': '60' });
}
