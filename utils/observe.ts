import { Observe } from 'expo-observe';
import * as Updates from 'expo-updates';

/**
 * Error and crash reporting, seen in the Observe tab of the Expo dashboard.
 *
 * Importing expo-observe is what starts it. Two things it offers are left out on
 * purpose, because they would send what people do on Mastodon to Expo:
 *
 * - The expo-router integration reports each screen's address, which here
 *   contains post and account ids.
 * - `markInteractive()` reports the slowest server contacted during launch,
 *   which is usually the person's own Mastodon server.
 *
 * For the same reason, don't put names, handles or post text in error messages.
 */
Observe.configure({
  // "preview" or "production", as set in eas.json.
  environment: Updates.channel || 'development',
});
