import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Observe } from 'expo-observe';
import { getPushProblem, setPushProblem, getPushCheckedUntil, setPushCheckedUntil } from './storage';

/**
 * Why a push was shown as "You have a new notification", without its details.
 *
 * - `not-run`: iOS never started Thrive's extension. This is known to happen
 *   after an app update, until the phone is restarted.
 * - `unreadable`: the extension ran but couldn't decrypt the message, most
 *   likely because the server is still using older keys.
 */
export type PushProblem = 'not-run' | 'unreadable';

type PushResult = PushProblem | 'complete' | 'no-content';

/** Read what the extension left behind. See targets/push/NotificationService.swift. */
function resultOf(notification: Notifications.Notification): PushResult | null {
  const { content, trigger } = notification.request;
  // Thrive's own notifications, from when push is off, have no part in this.
  if (!trigger || !('type' in trigger) || trigger.type !== 'push') return null;

  const data = (content.data ?? {}) as Record<string, unknown>;
  if (data.source === 'push') return data.notificationId ? 'complete' : 'unreadable';
  // Still encrypted, exactly as the relay sent it.
  return data.payload ? 'not-run' : 'no-content';
}

/**
 * Look at the pushes that have arrived since the last check and are still in
 * Notification Center.
 *
 * @returns the problem with the newest one, or null if it was fine or there is
 *   nothing new.
 */
export async function checkRecentPushes(): Promise<PushProblem | null> {
  if (Platform.OS !== 'ios') return null;

  try {
    const checkedUntil = await getPushCheckedUntil();
    const recent = (await Notifications.getPresentedNotificationsAsync())
      .filter(notification => notification.date > checkedUntil)
      .map(notification => ({ date: notification.date, result: resultOf(notification) }))
      .filter((push): push is { date: number; result: PushResult } => push.result !== null)
      .sort((a, b) => b.date - a.date);
    if (recent.length === 0) return null;

    const [newest] = recent;
    await setPushCheckedUntil(newest.date);

    const problem =
      newest.result === 'not-run' || newest.result === 'unreadable' ? newest.result : null;
    await setPushProblem(problem);
    if (newest.result !== 'complete') {
      // Only says what kind of failure it was, never what the push was about.
      Observe.logEvent('push.incomplete', {
        severity: 'warn',
        attributes: { result: newest.result, pushes: recent.length },
      });
    }
    return problem;
  } catch (error) {
    console.warn('[Push] Could not check recent pushes:', error);
    return null;
  }
}

export { getPushProblem };
