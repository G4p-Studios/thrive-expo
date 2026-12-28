import React, { useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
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
import AccountList from '@/components/AccountList';
import { search } from '@/lib/mastodon';
import type { MastodonAccount } from '@/types/mastodon';

interface AddAccountsModalProps {
  /** Accounts already added. */
  memberIds: Set<string>;
  onAdd: (account: MastodonAccount) => Promise<void>;
  onClose: () => void;
  /** Search only the accounts you follow. */
  onlyFollowing?: boolean;
  /** Whether an account may be added at all. */
  isAllowed?: (account: MastodonAccount) => boolean;
  /** What to know before adding somebody. */
  note: string;
  /** What to try when nobody is found. */
  emptyBody: string;
}

/** Search for accounts and add them to something. Mount it to open it. */
export default function AddAccountsModal({
  memberIds,
  onAdd,
  onClose,
  onlyFollowing,
  isAllowed,
  note,
  emptyBody,
}: AddAccountsModalProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MastodonAccount[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fail = (message: string) => {
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const handleSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed || searching) return;

    setSearching(true);
    setError('');
    try {
      const { accounts } = await search(trimmed, {
        type: 'accounts',
        following: onlyFollowing,
      });
      setResults(accounts);
      AccessibilityInfo.announceForAccessibility(
        accounts.length === 1 ? '1 result' : `${accounts.length} results`
      );
    } catch (e: any) {
      fail(e.message || 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  const handleAdd = async (account: MastodonAccount) => {
    setAddingId(account.id);
    setError('');
    try {
      await onAdd(account);
      AccessibilityInfo.announceForAccessibility(`Added ${account.displayName}`);
    } catch (e: any) {
      fail(e.message || `Could not add ${account.displayName}`);
    } finally {
      setAddingId(null);
    }
  };

  const renderAction = (account: MastodonAccount) => {
    const added = memberIds.has(account.id);
    const allowed = isAllowed ? isAllowed(account) : true;

    if (added || !allowed) {
      return (
        <Text style={[styles.note, { color: theme.textSecondary }]}>
          {added ? 'Added' : 'Doesn’t allow this'}
        </Text>
      );
    }
    return (
      <TouchableOpacity
        style={[styles.addButton, { backgroundColor: theme.primary }]}
        onPress={() => handleAdd(account)}
        disabled={addingId !== null}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`Add ${account.displayName}`}
        accessibilityState={{ disabled: addingId !== null, busy: addingId === account.id }}
      >
        {addingId === account.id ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.addText}>Add</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView style={[styles.container, { backgroundColor: theme.background, paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            Add accounts
          </Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.done}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Done"
          >
            <Text style={[styles.doneText, { color: theme.primary }]}>Done</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchRow}>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
            ]}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearch}
            placeholder="Name or handle"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search by name or handle"
          />
          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: theme.primary }]}
            onPress={handleSearch}
            disabled={!query.trim() || searching}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Search"
            accessibilityState={{ disabled: !query.trim() || searching, busy: searching }}
          >
            <Text style={styles.addText}>Search</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          {note}
        </Text>
        {error ? <Text style={[styles.hint, { color: theme.error }]}>{error}</Text> : null}

        {results || searching ? (
          <AccountList
            accounts={results ?? []}
            loading={searching}
            emptyTitle="Nobody found"
            emptyBody={emptyBody}
            renderActions={renderAction}
            onOpenAccount={onClose}
          />
        ) : null}
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  title: { fontSize: 20, fontWeight: '700' },
  done: { padding: 8 },
  doneText: { fontSize: 16, fontWeight: '600' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  input: { flex: 1, borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 16 },
  hint: { fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingTop: 10 },
  addButton: { minWidth: 64, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 18 },
  addText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  note: { fontSize: 13, maxWidth: 90, textAlign: 'right' },
});
