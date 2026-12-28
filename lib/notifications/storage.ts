import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEYS = {
  LAST_SEEN: 'thrive_last_seen_notification',
  PREFERENCES: 'thrive_notification_preferences',
  PUSH_ACTIVE: 'thrive_push_active',
  PUSH_PROBLEM: 'thrive_push_problem',
  PUSH_CHECKED_UNTIL: 'thrive_push_checked_until',
} as const;

async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
    } else {
      await SecureStore.setItemAsync(key, value);
    }
  } catch (error) {
    console.warn(`[Notifications] Could not save ${key}:`, error);
  }
}

/**
 * The newest notification id already shown, so a poll only announces what
 * arrived since. Written even when nothing is shown, to avoid re-checking the
 * same batch forever.
 */
export async function getLastSeenNotificationId(): Promise<string | null> {
  return getItem(KEYS.LAST_SEEN);
}

export async function setLastSeenNotificationId(id: string): Promise<void> {
  await setItem(KEYS.LAST_SEEN, id);
}

/**
 * Whether the server is pushing notifications to this phone. While it is,
 * Thrive must not also raise its own, or each would appear twice.
 */
export async function isPushActive(): Promise<boolean> {
  return (await getItem(KEYS.PUSH_ACTIVE)) === 'true';
}

export async function setPushActive(active: boolean): Promise<void> {
  // Nothing was tracked while push was on, so make the next check start afresh
  // rather than announce everything that push already delivered.
  if (!active && (await isPushActive())) await setItem(KEYS.LAST_SEEN, '');
  await setItem(KEYS.PUSH_ACTIVE, String(active));
}

/** What was wrong with the last push that arrived, if anything. See pushHealth.ts. */
export async function getPushProblem(): Promise<'not-run' | 'unreadable' | null> {
  const stored = await getItem(KEYS.PUSH_PROBLEM);
  return stored === 'not-run' || stored === 'unreadable' ? stored : null;
}

export async function setPushProblem(problem: 'not-run' | 'unreadable' | null): Promise<void> {
  await setItem(KEYS.PUSH_PROBLEM, problem ?? '');
}

/** When the newest push already looked at arrived. */
export async function getPushCheckedUntil(): Promise<number> {
  return Number(await getItem(KEYS.PUSH_CHECKED_UNTIL)) || 0;
}

export async function setPushCheckedUntil(date: number): Promise<void> {
  await setItem(KEYS.PUSH_CHECKED_UNTIL, String(date));
}

export interface NotificationPreferences {
  enabled: boolean;
  sound: boolean;
  /** Per Mastodon notification type. Absent means allowed. */
  types: Record<string, boolean>;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  sound: true,
  types: {
    mention: true,
    reblog: true,
    favourite: true,
    follow: true,
    follow_request: true,
    poll: true,
    update: true,
    status: false,
  },
};

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const stored = await getItem(KEYS.PREFERENCES);
  if (!stored) return DEFAULT_NOTIFICATION_PREFERENCES;

  try {
    const parsed = JSON.parse(stored);
    // Merge rather than replace, so a type added in a later version keeps its
    // default instead of arriving switched off.
    return {
      enabled: parsed.enabled ?? DEFAULT_NOTIFICATION_PREFERENCES.enabled,
      sound: parsed.sound ?? DEFAULT_NOTIFICATION_PREFERENCES.sound,
      types: { ...DEFAULT_NOTIFICATION_PREFERENCES.types, ...(parsed.types ?? {}) },
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export async function setNotificationPreferences(
  preferences: NotificationPreferences
): Promise<void> {
  await setItem(KEYS.PREFERENCES, JSON.stringify(preferences));
}
