import { requireOptionalNativeModule } from 'expo';

interface PushKeysModule {
  /**
   * The public keys a Mastodon server should encrypt notifications to, created
   * on first use. Also records whether notifications should play a sound.
   */
  prepare(sound: boolean): Promise<{ p256dh: string; auth: string }>;
  /** Delete the keys, so anything still on its way can't be read. */
  clear(): Promise<void>;
}

/** Null on Android, on the web, and in builds made before push was added. */
export const PushKeys = requireOptionalNativeModule<PushKeysModule>('PushKeys');
