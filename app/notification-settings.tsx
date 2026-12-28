import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  useColorScheme,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Stack } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import FormList from '@/components/FormList';
import {
  getNotificationPreferences,
  setNotificationPreferences,
  getPermissionState,
  requestNotificationPermission,
  updateNotificationDelivery,
  getPushProblem,
  type NotificationPreferences,
  type PermissionState,
  type PushState,
  type PushProblem,
} from '@/lib/notifications';

const TYPES: { key: string; label: string; hint: string }[] = [
  { key: 'mention', label: 'Mentions and replies', hint: 'Somebody mentions you or replies' },
  { key: 'favourite', label: 'Likes', hint: 'Somebody likes your post' },
  { key: 'reblog', label: 'Boosts', hint: 'Somebody boosts your post' },
  { key: 'follow', label: 'New followers', hint: 'Somebody follows you' },
  { key: 'follow_request', label: 'Follow requests', hint: 'Somebody asks to follow you' },
  { key: 'poll', label: 'Poll results', hint: 'A poll you voted in ends' },
  { key: 'update', label: 'Post edits', hint: 'A post you interacted with is edited' },
  { key: 'status', label: 'New posts', hint: 'Somebody you have notifications on for posts' },
];

/** Being straight about how quickly notifications will arrive. */
function describeDelivery(pushState: PushState | null, problem: PushProblem | null): string {
  if (pushState === 'active' && problem === 'not-run') {
    return 'The last notification arrived without its details, because your phone did not start the part of Thrive that reads them. This can happen after an update. Restarting your phone should fix it.';
  }
  if (pushState === 'active' && problem === 'unreadable') {
    return 'The last notification arrived without its details. Thrive has set up instant notifications again, so the next one should be complete.';
  }
  switch (pushState) {
    case 'active':
      return 'Notifications arrive as they happen. They are encrypted on the way, so only your phone can read them.';
    case 'failed':
      return 'Thrive could not turn on instant notifications, and will keep trying. Until then it checks while it is open, and every so often in the background, so some can be a few minutes late.';
    default:
      return 'Thrive checks for notifications while it is open, and every so often in the background. Because of that, ones that arrive while the app is closed can be a few minutes late.';
  }
}

export default function NotificationSettingsScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? colors.dark : colors.light;

  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [pushState, setPushState] = useState<PushState | null>(null);
  const [pushProblem, setPushProblem] = useState<PushProblem | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [prefs, state] = await Promise.all([
        getNotificationPreferences(),
        getPermissionState(),
      ]);
      if (cancelled) return;
      setPreferences(prefs);
      setPermission(state);
      setLoading(false);

      const delivery = await updateNotificationDelivery();
      const problem = await getPushProblem();
      if (cancelled) return;
      setPushState(delivery);
      setPushProblem(problem);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(async (next: NotificationPreferences) => {
    setPreferences(next);
    await setNotificationPreferences(next);

    setPushState(await updateNotificationDelivery());
  }, []);

  const handleEnable = useCallback(async () => {
    setRequesting(true);
    const state = await requestNotificationPermission();
    setPermission(state);
    setRequesting(false);

    if (state === 'granted' && preferences) {
      await save({ ...preferences, enabled: true });
    }
  }, [preferences, save]);

  if (loading || !preferences) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: 'Notifications', headerShown: true, headerBackTitle: 'Back' }} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      </View>
    );
  }

  const blocked = permission === 'denied';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Notifications', headerShown: true, headerBackTitle: 'Back' }} />

      <FormList
        sections={[
          ...(permission !== 'granted'
            ? [
                {
                  key: 'permission',
                  title: blocked ? 'Notifications are turned off' : 'Turn on notifications',
                  footer: blocked
                    ? 'Your device is blocking notifications for Thrive. You can turn them back on in system settings.'
                    : 'Thrive needs your permission before it can show you anything.',
                  rows: [
                    {
                      type: 'button' as const,
                      key: 'allow',
                      label: blocked ? 'Open system settings' : 'Allow notifications',
                      disabled: requesting,
                      onPress: blocked ? () => Linking.openSettings() : handleEnable,
                    },
                  ],
                },
              ]
            : []),
          {
            key: 'main',
            footer: describeDelivery(pushState, pushProblem),
            rows: [
              {
                type: 'switch',
                key: 'enabled',
                label: 'Notifications',
                hint: 'Show notifications from your Mastodon account',
                value: preferences.enabled && permission === 'granted',
                disabled: permission !== 'granted',
                onChange: value => save({ ...preferences, enabled: value }),
              },
              {
                type: 'switch',
                key: 'sound',
                label: 'Sound',
                hint: 'Play a sound when a notification arrives',
                value: preferences.sound,
                disabled: !preferences.enabled || permission !== 'granted',
                onChange: value => save({ ...preferences, sound: value }),
              },
            ],
          },
          {
            key: 'types',
            title: 'What to tell me about',
            rows: TYPES.map(type => ({
              type: 'switch' as const,
              key: type.key,
              label: type.label,
              hint: type.hint,
              value: preferences.types[type.key] !== false,
              disabled: !preferences.enabled || permission !== 'granted',
              onChange: (value: boolean) =>
                save({ ...preferences, types: { ...preferences.types, [type.key]: value } }),
            })),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
