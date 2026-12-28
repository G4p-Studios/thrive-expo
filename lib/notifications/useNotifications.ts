import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { getNotification, primeCurrentAccount } from '@/lib/mastodon';
import { checkForNewNotifications } from './poller';
import { updateNotificationDelivery } from './push';
import { initialiseNotifications } from './setup';

/** How often to look for new notifications while the app is on screen. */
const FOREGROUND_INTERVAL_MS = 60_000;

/**
 * Keep notifications flowing and route taps to the right screen.
 *
 * Mounted once from the root layout. Where push works, the server delivers
 * notifications and this only keeps the subscription in step. Otherwise it polls
 * every minute while the app is on screen, and the background task covers the
 * rest, on the operating system's schedule rather than ours.
 */
export function useNotifications(): void {
  const router = useRouter();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Handler and channels.
  useEffect(() => {
    (async () => {
      // Needed by the mention earcon, which cannot await inside a handler.
      await primeCurrentAccount();
      await initialiseNotifications();
    })();
  }, []);

  // Poll while the app is in the foreground, and once immediately on return —
  // coming back to the app is exactly when someone expects to see what is new.
  useEffect(() => {
    // Delivery is checked every time because it depends on things that change
    // outside this screen: signing in, and the system's permission setting.
    const check = () => {
      updateNotificationDelivery()
        .then(() => checkForNewNotifications())
        .catch(() => {});
    };

    const startPolling = () => {
      if (intervalRef.current) return;
      check();
      intervalRef.current = setInterval(check, FOREGROUND_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const handleChange = (state: AppStateStatus) => {
      if (state === 'active') startPolling();
      else stopPolling();
    };

    if (AppState.currentState === 'active') startPolling();
    const subscription = AppState.addEventListener('change', handleChange);

    return () => {
      subscription.remove();
      stopPolling();
    };
  }, []);

  // Tapping a notification should land on the thing it is about.
  useEffect(() => {
    const open = (statusId?: string, accountId?: string) => {
      if (statusId) router.push(`/post/${statusId}` as any);
      else if (accountId) router.push(`/account/${accountId}` as any);
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(async response => {
      const data = response.notification.request.content.data as {
        statusId?: string;
        accountId?: string;
        /** 'push' when the server sent it, rather than Thrive's own check. */
        source?: string;
        notificationId?: string;
      } | null;

      if (data?.source !== 'push') {
        open(data?.statusId, data?.accountId);
        return;
      }

      // A push only says which notification it is, so look up what it is about.
      try {
        if (!data.notificationId) throw new Error('The push could not be decrypted');
        const notification = await getNotification(data.notificationId);
        open(notification.status?.id, notification.account.id);
      } catch (error) {
        console.warn('[Push] Could not look up the notification:', error);
        router.push('/(tabs)/(notifications)' as any);
      }
    });

    return () => subscription.remove();
  }, [router]);
}
