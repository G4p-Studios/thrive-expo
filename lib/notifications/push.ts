import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {
  MastodonAPIError,
  createPushSubscription,
  deletePushSubscription,
  getAccessToken,
  getInstanceUrl,
} from '@/lib/mastodon';
import { PushKeys } from '@/modules/push-keys';
import { registerBackgroundCheck, unregisterBackgroundCheck } from './background';
import { checkRecentPushes } from './pushHealth';
import { getPermissionState } from './setup';
import {
  getNotificationPreferences,
  isPushActive,
  setPushActive,
  type NotificationPreferences,
} from './storage';

/**
 * How notifications are currently reaching this phone.
 *
 * - `active`: pushed the moment they happen.
 * - `failed`: push is possible here but could not be set up, so Thrive checks
 *   for notifications itself, and tries again later.
 * - `unavailable`: this device or build can't do push, so Thrive checks itself.
 * - `off`: notifications are turned off, not permitted, or nobody is signed in.
 */
export type PushState = 'active' | 'failed' | 'unavailable' | 'off';

const RELAY_URL: string | undefined = Constants.expoConfig?.extra?.pushRelayUrl;

/** What the current subscription was made for, so it is only renewed when that changes. */
let subscribedFor: string | null = null;

/** Runs one change at a time: flicking several switches must not race. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work, work);
  queue = result.catch(() => {});
  return result;
}

function alertsFor({ types }: NotificationPreferences) {
  const wants = (type: string) => types[type] !== false;
  return {
    mention: wants('mention'),
    status: wants('status'),
    reblog: wants('reblog'),
    follow: wants('follow'),
    followRequest: wants('follow_request'),
    favourite: wants('favourite'),
    poll: wants('poll'),
    update: wants('update'),
  };
}

/** The address the Mastodon server should send this phone's notifications to. */
async function getEndpoint(): Promise<string> {
  const { data } = await Notifications.getExpoPushTokenAsync();
  const token = /^Expo(?:nent)?PushToken\[(.+)\]$/.exec(data)?.[1];
  if (!token) throw new Error('Unexpected push token format');
  return `${RELAY_URL}/api/push/${encodeURIComponent(token)}`;
}

async function unsubscribe(): Promise<void> {
  subscribedFor = null;
  try {
    await deletePushSubscription();
  } catch (error) {
    console.warn('[Push] Could not remove the subscription:', error);
  }
  try {
    // Even if the server keeps sending, nothing more can be read.
    await PushKeys?.clear();
  } catch (error) {
    console.warn('[Push] Could not clear the keys:', error);
  }
  await setPushActive(false);
}

async function syncPush(): Promise<PushState> {
  const [instanceUrl, accessToken, preferences, permission] = await Promise.all([
    getInstanceUrl(),
    getAccessToken(),
    getNotificationPreferences(),
    getPermissionState(),
  ]);

  if (!instanceUrl || !accessToken) return 'off';
  if (!preferences.enabled || permission !== 'granted') {
    if (await isPushActive()) await unsubscribe();
    return 'off';
  }

  // Android would also need Firebase, and its own way to decrypt.
  if (Platform.OS !== 'ios' || !Device.isDevice || !PushKeys || !RELAY_URL) return 'unavailable';

  // If the last push couldn't be read, the server's keys and ours have parted
  // ways. Start again with new ones.
  if ((await checkRecentPushes()) === 'unreadable') {
    subscribedFor = null;
    await PushKeys.clear().catch(error => console.warn('[Push] Could not clear the keys:', error));
  }

  const wanted = JSON.stringify([instanceUrl, accessToken, preferences.sound, preferences.types]);
  if (subscribedFor === wanted) return 'active';

  try {
    const [endpoint, keys] = [await getEndpoint(), await PushKeys.prepare(preferences.sound)];
    // This replaces any earlier subscription, so it is safe to repeat. Doing it
    // once per launch also repairs one that the server has dropped.
    await createPushSubscription({ endpoint, ...keys, alerts: alertsFor(preferences) });
    subscribedFor = wanted;
    await setPushActive(true);
    return 'active';
  } catch (error) {
    console.warn('[Push] Could not subscribe:', error);
    // When offline, a subscription from an earlier launch still stands. When
    // the server itself says no, it doesn't.
    if (error instanceof MastodonAPIError && error.status < 500 && !error.isRateLimited) {
      await setPushActive(false);
    }
    return (await isPushActive()) ? 'active' : 'failed';
  }
}

/**
 * Make notifications arrive the best way this phone allows, following the
 * current settings: push if possible, otherwise checking in the background.
 *
 * Cheap when nothing has changed, so it can be called freely.
 */
export function updateNotificationDelivery(): Promise<PushState> {
  return enqueue(async () => {
    const state = await syncPush();
    if (state === 'failed' || state === 'unavailable') await registerBackgroundCheck();
    else await unregisterBackgroundCheck();
    return state;
  });
}

/** Stop notifications for this account. Call before signing out. */
export function stopNotificationDelivery(): Promise<void> {
  return enqueue(async () => {
    if (await isPushActive()) await unsubscribe();
    await unregisterBackgroundCheck();
  });
}
