import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter, useSegments } from 'expo-router';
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
  // An object, so that two taps leading to the same screen still count as two.
  const [destination, setDestination] = useState<{ path: string } | null>(null);
  const openedRef = useRef<{ path: string } | null>(null);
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
    if (Platform.OS === 'web') return;

    let handled: string | undefined;
    const handle = (response: Notifications.NotificationResponse) => {
      // A tap can be reported twice around launch, once in each way below.
      const { identifier } = response.notification.request;
      if (identifier === handled) return;
      handled = identifier;

      // Otherwise it would be reported again if the app's code reloads.
      Notifications.clearLastNotificationResponse();
      findDestination(response).then(path => setDestination({ path }));
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    // A tap that launches the app happens before anything is listening.
    const launchedBy = Notifications.getLastNotificationResponse();
    if (launchedBy) handle(launchedBy);

    return () => subscription.remove();
  }, []);

  // The start screen replaces itself with Home, or with the sign-in screen. Wait
  // for that, or it would replace the post. Home then stays underneath, so Back
  // has somewhere to go.
  const [firstSegment] = useSegments() as string[];
  const hasStarted =
    firstSegment !== undefined &&
    firstSegment !== 'connect-mastodon' &&
    firstSegment !== 'mastodon-callback';

  useEffect(() => {
    if (!hasStarted || !destination || openedRef.current === destination) return;
    openedRef.current = destination;
    router.push(destination.path as any);
  }, [hasStarted, destination, router]);
}

/** The screen for whatever a tapped notification is about. */
async function findDestination(response: Notifications.NotificationResponse): Promise<string> {
  const data = response.notification.request.content.data as {
    statusId?: string;
    accountId?: string;
    /** 'push' when the server sent it, rather than Thrive's own check. */
    source?: string;
    notificationId?: string;
  } | null;

  let { statusId, accountId } = data ?? {};

  // A push only says which notification it is, so look up what it is about.
  if (data?.source === 'push' && data.notificationId) {
    try {
      const notification = await getNotification(data.notificationId);
      statusId = notification.status?.id;
      accountId = notification.account.id;
    } catch (error) {
      console.warn('[Push] Could not look up the notification:', error);
    }
  }

  if (statusId) return `/post/${statusId}`;
  if (accountId) return `/account/${accountId}`;
  return '/(tabs)/(notifications)';
}
