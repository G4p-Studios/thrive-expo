import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { Stack, router } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import FormList from '@/components/FormList';
import { IconSymbol } from '@/components/IconSymbol';
import {
  getNotificationPolicy,
  updateNotificationPolicy,
  MastodonAPIError,
  type NotificationPolicy,
  type NotificationPolicyAction,
  type NotificationPolicyUpdate,
} from '@/lib/mastodon';

type CategoryKey = keyof NotificationPolicyUpdate;

const CATEGORIES: { key: CategoryKey; label: string; hint: string }[] = [
  {
    key: 'forNotFollowing',
    label: "People you don't follow",
    hint: 'Anyone whose posts you have not chosen to see',
  },
  {
    key: 'forNotFollowers',
    label: "People who don't follow you",
    hint: 'They can still see your public posts',
  },
  {
    key: 'forNewAccounts',
    label: 'Brand new accounts',
    hint: 'Accounts created in the last 30 days, which is the usual shape of a spam wave',
  },
  {
    key: 'forPrivateMentions',
    label: 'Unsolicited messages',
    hint: 'Messages from people you do not follow, and who are not replying to you',
  },
  {
    key: 'forLimitedAccounts',
    label: 'Accounts your server has limited',
    hint: 'Accounts your moderators have restricted but not suspended',
  },
];

const ACTIONS: { value: NotificationPolicyAction; label: string; hint: string }[] = [
  { value: 'accept', label: 'Allow', hint: 'Notify you as normal' },
  { value: 'filter', label: 'Review', hint: 'Hold it for you to look at first' },
  { value: 'drop', label: 'Ignore', hint: 'Discard it without telling you' },
];

export default function NotificationFilteringScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? colors.dark : colors.light;

  const [policy, setPolicy] = useState<NotificationPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [unsupported, setUnsupported] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const loaded = await getNotificationPolicy();
        if (!cancelled) setPolicy(loaded);
      } catch (error: any) {
        if (cancelled) return;
        // Filtering arrived in Mastodon 4.3. On anything older this is not a
        // failure — the server simply cannot do it, and saying so beats an
        // error somebody can do nothing about.
        if (error instanceof MastodonAPIError && error.status === 404) {
          setUnsupported(true);
        } else {
          setErrorMessage(error.message || 'Could not load your filtering rules');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const choose = useCallback(
    async (key: CategoryKey, value: NotificationPolicyAction) => {
      if (!policy || policy[key] === value) return;

      const previous = policy;
      // Move the selection now; a control that lags behind the tap reads as
      // not having worked.
      setPolicy({ ...policy, [key]: value });

      try {
        const saved = await updateNotificationPolicy({ [key]: value });
        setPolicy(saved);
      } catch (error: any) {
        setPolicy(previous);
        setErrorMessage(error.message || 'Could not save that change');
      }
    },
    [policy]
  );

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen options={SCREEN_OPTIONS} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      </View>
    );
  }

  if (unsupported || !policy) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen options={SCREEN_OPTIONS} />
        <View style={styles.center}>
          <IconSymbol
            ios_icon_name="line.3.horizontal.decrease.circle"
            android_material_icon_name="filter-list"
            size={56}
            color={theme.textSecondary}
            style={{ marginBottom: 16 }}
            accessible={false}
          />
          <Text style={[styles.emptyTitle, { color: theme.text }]} accessibilityRole="header">
            Your server can't filter notifications
          </Text>
          <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
            This needs Mastodon 4.3 or newer. Everything else in Thrive works as usual — only these
            rules are unavailable.
          </Text>
        </View>
      </View>
    );
  }

  const pending = policy.pendingRequestsCount;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={SCREEN_OPTIONS} />

      <FormList
        sections={[
          {
            key: 'waiting',
            footer:
              'These rules decide what reaches you before it becomes a notification. Nothing here blocks or mutes anybody, and nobody is told what you choose.',
            rows: [
              {
                type: 'link',
                key: 'requests',
                label: 'Filtered notifications',
                hint: 'People held for you to review',
                value: pending > 0 ? `${pending} waiting` : 'Nobody waiting',
                ios: 'tray',
                android: 'inbox',
                onPress: () => router.push('/notification-requests' as any),
              },
            ],
          },
          {
            key: 'rules',
            title: 'Notifications from',
            footer:
              'Allow notifies you as normal. Review holds it for you to look at first. Ignore discards it without telling you.',
            rows: CATEGORIES.map(category => ({
              type: 'picker' as const,
              key: category.key,
              label: category.label,
              hint: category.hint,
              value: policy[category.key] ?? 'accept',
              options: ACTIONS,
              onChange: (value: string) =>
                choose(category.key, value as NotificationPolicyAction),
            })),
          },
        ]}
      />

      <ConfirmModal
        visible={!!errorMessage}
        title="Something went wrong"
        message={errorMessage}
        confirmLabel="OK"
        onConfirm={() => setErrorMessage('')}
      />
    </View>
  );
}

const SCREEN_OPTIONS = {
  title: 'Filtering',
  headerShown: true,
  headerBackTitle: 'Back',
} as const;

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  emptyBody: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
