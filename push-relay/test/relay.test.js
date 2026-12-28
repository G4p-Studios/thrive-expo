import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { POST } from '../api/push/[token].js';
import { createReceiver, decrypt, encrypt } from './webpush.js';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';
const NOTIFICATION = JSON.stringify({
  access_token: 'secret', notification_id: 123, notification_type: 'mention',
  title: 'You were mentioned by Zoë', body: 'Hello 👋',
});

const realFetch = globalThis.fetch;
let sent;
let answer;

beforeEach(() => {
  sent = [];
  answer = () => Response.json({ data: { status: 'ok', id: 'x' } });
  globalThis.fetch = async (url, init) => { sent.push({ url, message: JSON.parse(init.body) }); return answer(); };
  console.error = () => {};
});
afterEach(() => { globalThis.fetch = realFetch; });

const push = (body, headers = {}, token = TOKEN) =>
  POST(new Request(`https://relay.test/api/push/${token}`, { method: 'POST', body, headers }));

test('decrypts the example published in RFC 8291', () => {
  const receiver = createReceiver('q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', 'BTBZMqHH6r4Tts7J_aSIgg');
  const payload = 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';
  assert.equal(decrypt({ encoding: 'aes128gcm', payload }, receiver), 'When I grow up, I want to be a watermelon');
});

for (const encoding of ['aes128gcm', 'aesgcm']) {
  test(`a ${encoding} message reaches the phone and can be decrypted there`, async () => {
    const receiver = createReceiver();
    const { body, headers } = encrypt(NOTIFICATION, receiver, encoding);
    const response = await push(body, { ...headers, ttl: '172800' });

    assert.equal(response.status, 201);
    const { message } = sent[0];
    assert.equal(message.to, `ExponentPushToken[${TOKEN}]`);
    assert.equal(message.mutableContent, true);
    assert.equal(message.ttl, 172800);
    assert.ok(JSON.stringify(message).length < 4096);
    assert.ok(!JSON.stringify(message).includes('secret'));
    assert.equal(decrypt(message.data, receiver), NOTIFICATION);
  });
}

test('a message too big for Apple still tells you something arrived', async () => {
  assert.equal((await push(Buffer.alloc(4000, 1), { 'content-encoding': 'aes128gcm' })).status, 201);
  assert.equal(sent[0].message.data, undefined);
  assert.equal(sent[0].message.body, 'You have a new notification');
});

test('a malformed token is refused without contacting Expo', async () => {
  assert.equal((await push('x', {}, 'bad!')).status, 404);
  assert.equal(sent.length, 0);
});

test('an unregistered phone ends the subscription', async () => {
  answer = () => Response.json({ data: { status: 'error', details: { error: 'DeviceNotRegistered' } } });
  assert.equal((await push('x')).status, 410);
});

test('temporary and setup problems never end the subscription', async () => {
  const cases = [
    () => new Response(null, { status: 429 }),
    () => new Response(null, { status: 400 }),
    () => { throw new TypeError('offline'); },
    () => Response.json({ data: { status: 'error', details: { error: 'InvalidCredentials' } } }),
  ];
  for (const next of cases) { answer = next; assert.equal((await push('x')).status, 503); }
});
