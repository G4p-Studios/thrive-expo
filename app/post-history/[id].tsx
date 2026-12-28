import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import {
  formatDateTime,
  getStatusHistory,
  joinSpokenParts,
  stripHtml,
  type StatusEdit,
} from '@/lib/mastodon';

/** Every version of an edited post, newest first. */
export default function PostHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [versions, setVersions] = useState<StatusEdit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    getStatusHistory(id)
      .then(found => {
        // The server sends the original first.
        if (!cancelled) setVersions([...found].reverse());
      })
      .catch((e: any) => {
        if (!cancelled) setError(e.message || 'Could not load the edit history');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Edit history', headerShown: true, headerBackTitle: 'Back' }} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : (
        <FlatList
          data={versions}
          keyExtractor={(item, index) => `${item.createdAt}-${index}`}
          renderItem={({ item, index }) => {
            const which =
              index === versions.length - 1 ? 'Original' : index === 0 ? 'Current' : 'Edited';
            const when = formatDateTime(item.createdAt);
            const warning = item.spoilerText.trim()
              ? `Content warning: ${item.spoilerText.trim()}`
              : '';
            const text = stripHtml(item.content).trim() || 'No text';

            return (
              <View
                style={[styles.version, { borderBottomColor: theme.border }]}
                accessible={true}
                accessibilityLabel={joinSpokenParts([`${which}, ${when}`, warning, text].filter(Boolean))}
              >
                <Text style={[styles.when, { color: theme.textSecondary }]}>
                  {which}, {when}
                </Text>
                {warning ? <Text style={[styles.text, { color: theme.text }]}>{warning}</Text> : null}
                <Text style={[styles.text, { color: theme.text }]}>{text}</Text>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={[styles.text, { color: theme.text }]}>
                {error || 'This post has not been edited.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  version: { padding: 16, gap: 6, borderBottomWidth: 1 },
  when: { fontSize: 13, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 22 },
});
