import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { Stack } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import ScheduleModal from '@/components/ScheduleModal';
import {
  cancelScheduledStatus,
  formatDateTime,
  getScheduledStatuses,
  joinSpokenParts,
  rescheduleStatus,
  type PageCursor,
  type ScheduledStatus,
} from '@/lib/mastodon';

const soonestFirst = (posts: ScheduledStatus[]) =>
  [...posts].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

/** Posts waiting to go out. Their time can change; their text can't. */
export default function ScheduledPostsScreen() {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [posts, setPosts] = useState<ScheduledStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [moving, setMoving] = useState<ScheduledStatus | null>(null);
  const [cancelling, setCancelling] = useState<ScheduledStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        // All of them, so that they can be put in the order they will go out.
        const all: ScheduledStatus[] = [];
        let cursor: PageCursor | null = null;
        do {
          const page: { statuses: ScheduledStatus[]; next: PageCursor | null } =
            await getScheduledStatuses(cursor);
          all.push(...page.statuses);
          cursor = page.statuses.length > 0 ? page.next : null;
        } while (cursor && !cancelled);
        if (!cancelled) setPosts(soonestFirst(all));
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load your scheduled posts');
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const handleMove = async (date: Date) => {
    if (!moving) return;
    const { id } = moving;
    setMoving(null);
    try {
      const updated = await rescheduleStatus(id, date);
      setPosts(prev => soonestFirst(prev.map(p => (p.id === id ? updated : p))));
      AccessibilityInfo.announceForAccessibility(`Moved to ${formatDateTime(date)}`);
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not change the time');
    }
  };

  const handleCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      await cancelScheduledStatus(cancelling.id);
      setPosts(prev => prev.filter(p => p.id !== cancelling.id));
      AccessibilityInfo.announceForAccessibility('Scheduled post deleted');
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not delete that post');
    } finally {
      setBusy(false);
      setCancelling(null);
    }
  };

  const renderItem = ({ item }: { item: ScheduledStatus }) => {
    const when = formatDateTime(item.scheduledAt);
    const media = item.mediaAttachments.length;
    const attachments = media ? `${media} ${media === 1 ? 'attachment' : 'attachments'}` : '';
    const warning = item.spoilerText ? `Content warning: ${item.spoilerText}` : '';

    return (
      <View style={[styles.item, { borderBottomColor: theme.border }]}>
        <View
          accessible={true}
          accessibilityLabel={joinSpokenParts([when, warning, item.text, attachments].filter(Boolean))}
        >
          <Text style={[styles.when, { color: theme.textSecondary }]}>{when}</Text>
          {warning ? <Text style={[styles.text, { color: theme.text }]}>{warning}</Text> : null}
          <Text style={[styles.text, { color: theme.text }]}>{item.text}</Text>
          {attachments ? (
            <Text style={[styles.when, { color: theme.textSecondary }]}>{attachments}</Text>
          ) : null}
        </View>
        <View style={styles.buttons}>
          <TouchableOpacity
            style={[styles.button, { borderColor: theme.border }]}
            onPress={() => setMoving(item)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Change time"
          >
            <Text style={[styles.buttonText, { color: theme.text }]}>Change time</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, { borderColor: theme.border }]}
            onPress={() => setCancelling(item)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Delete"
          >
            <Text style={[styles.buttonText, { color: theme.error }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{ title: 'Scheduled Posts', headerShown: true, headerBackTitle: 'Back' }}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                setReloadToken(t => t + 1);
              }}
              tintColor={theme.text}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={[styles.empty, { color: theme.text }]}>
                Nothing scheduled. When writing a post, choose Send later to pick a time.
              </Text>
            </View>
          }
          contentContainerStyle={posts.length === 0 ? styles.emptyContent : undefined}
        />
      )}

      {moving && (
        <ScheduleModal
          value={new Date(moving.scheduledAt)}
          onChoose={handleMove}
          onClose={() => setMoving(null)}
        />
      )}

      <ConfirmModal
        visible={cancelling !== null}
        title="Delete this scheduled post?"
        message="It will not be sent, and its text will be lost."
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={handleCancel}
        onCancel={() => setCancelling(null)}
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

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  item: { padding: 16, gap: 12, borderBottomWidth: 1 },
  when: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  text: { fontSize: 16, lineHeight: 22 },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  buttonText: { fontSize: 14, fontWeight: '600' },
  empty: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  emptyContent: { flexGrow: 1 },
});
