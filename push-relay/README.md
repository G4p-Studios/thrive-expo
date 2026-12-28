# Thrive push relay

Mastodon sends notifications as Web Push, which iPhones can't receive directly.
This one function takes each message and passes it to Expo's push service, which
delivers it through Apple.

- **It can't read notifications.** They are encrypted by the Mastodon server and
  decrypted on the phone, by the extension in `targets/push`.
- **It stores nothing.** The phone's push token is part of the address that
  Thrive gives the Mastodon server. That address will show in Vercel's request
  logs for as long as Vercel keeps them.
- **It holds no secrets.** Apple's push key lives with Expo, under EAS
  credentials.

It runs on Vercel as the `thrive-push-relay` project. The app reads its address
from `extra.pushRelayUrl` in `app.json`.

Run the tests with `npm test`. They need no packages installed.
