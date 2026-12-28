import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/styles/commonStyles';
import KeyboardSafeView from '@/components/KeyboardSafeView';
import { getCustomEmoji } from '@/lib/mastodon';
import type { MastodonEmoji } from '@/types/mastodon';

interface EmojiPickerProps {
  onPick: (emoji: MastodonEmoji) => void;
  onClose: () => void;
}

/**
 * The server's own emoji. A list with names rather than a grid of pictures,
 * since the names are all a screen reader has to go on. Mount it to open it.
 */
export default function EmojiPicker({ onPick, onClose }: EmojiPickerProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();

  const [emoji, setEmoji] = useState<MastodonEmoji[] | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getCustomEmoji()
      .then(found => {
        if (!cancelled) setEmoji(found);
      })
      .catch((e: any) => {
        if (!cancelled) setError(e.message || 'Could not load the emoji');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const wanted = query.trim().toLowerCase();
  const shown = (emoji ?? []).filter(e => e.shortcode.toLowerCase().includes(wanted));

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView style={[styles.container, { backgroundColor: theme.background, paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            Custom emoji
          </Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.cancel}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={[styles.name, { color: theme.primary }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={[
            styles.input,
            { color: theme.text, borderColor: theme.border, backgroundColor: theme.card },
          ]}
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search emoji"
        />
        {!emoji && !error ? (
          <ActivityIndicator style={styles.message} size="large" color={theme.text} />
        ) : (
          <FlatList
            data={shown}
            keyExtractor={item => item.shortcode}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.row, { borderBottomColor: theme.border }]}
                onPress={() => {
                  onPick(item);
                  onClose();
                }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={item.shortcode}
              >
                <Image source={{ uri: item.staticUrl }} style={styles.image} accessible={false} />
                <Text style={[styles.name, { color: theme.text }]}>{item.shortcode}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <Text style={[styles.message, { color: theme.text }]}>
                {error || (wanted ? 'No emoji by that name.' : 'Your server has no emoji of its own.')}
              </Text>
            }
          />
        )}
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  title: { fontSize: 20, fontWeight: '700' },
  cancel: { padding: 8 },
  input: { marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  image: { width: 28, height: 28, resizeMode: 'contain' },
  name: { fontSize: 16 },
  message: { padding: 32, textAlign: 'center', fontSize: 16 },
});
