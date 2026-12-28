import { get } from '../client';
import { mapEmoji } from '../mappers';
import type { MastodonEmoji } from '@/types/mastodon';

let cached: Promise<MastodonEmoji[]> | null = null;

/**
 * The server's own emoji, in alphabetical order. Fetched once each time the app
 * runs: servers can have thousands, and they rarely change.
 */
export function getCustomEmoji(): Promise<MastodonEmoji[]> {
  if (!cached) {
    cached = get<any[]>('/api/v1/custom_emojis')
      .then(raw =>
        (raw || [])
          .map(mapEmoji)
          .filter(emoji => emoji.visibleInPicker)
          .sort((a, b) => a.shortcode.localeCompare(b.shortcode))
      )
      .catch(error => {
        cached = null;
        throw error;
      });
  }
  return cached;
}

/** Forget them, because the next account may be on another server. */
export function clearCustomEmoji(): void {
  cached = null;
}
