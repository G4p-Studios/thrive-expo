import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import AccountList from '@/components/AccountList';
import AddAccountsModal from '@/components/AddAccountsModal';
import ConfirmModal from '@/components/ConfirmModal';
import { addAccountsToList, getListAccounts, removeAccountsFromList } from '@/lib/mastodon';
import type { MastodonAccount } from '@/types/mastodon';

/** Who is in a custom feed. */
export default function ListAccountsScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [accounts, setAccounts] = useState<MastodonAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    (async () => {
      try {
        const found = await getListAccounts(id);
        if (!cancelled) setAccounts(found);
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load the accounts');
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
  }, [id, reloadToken]);

  const handleAdd = async (account: MastodonAccount) => {
    await addAccountsToList(id, [account.id]);
    setAccounts(prev => [account, ...prev]);
  };

  const handleRemove = async (account: MastodonAccount) => {
    setBusyId(account.id);
    try {
      await removeAccountsFromList(id, [account.id]);
      setAccounts(prev => prev.filter(a => a.id !== account.id));
      AccessibilityInfo.announceForAccessibility(`Removed ${account.displayName}`);
    } catch (error: any) {
      setErrorMessage(error.message || `Could not remove ${account.displayName}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: title ? `Accounts in ${title}` : 'Accounts',
          headerShown: true,
          headerBackTitle: 'Back',
        }}
      />

      <AccountList
        accounts={accounts}
        loading={loading}
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          setReloadToken(t => t + 1);
        }}
        header={
          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: theme.primary }]}
            onPress={() => setAdding(true)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Add accounts"
          >
            <Text style={styles.addText}>Add accounts</Text>
          </TouchableOpacity>
        }
        emptyTitle="Nobody here yet"
        emptyBody="Add accounts you follow, and their posts will show in this feed."
        renderActions={account => (
          <TouchableOpacity
            style={[styles.removeButton, { borderColor: theme.border }]}
            onPress={() => handleRemove(account)}
            disabled={busyId !== null}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${account.displayName}`}
            accessibilityState={{ disabled: busyId !== null, busy: busyId === account.id }}
          >
            <Text style={[styles.removeText, { color: theme.text }]}>Remove</Text>
          </TouchableOpacity>
        )}
      />

      {adding && (
        <AddAccountsModal
          memberIds={new Set(accounts.map(a => a.id))}
          onAdd={handleAdd}
          onClose={() => setAdding(false)}
          onlyFollowing
          note="Only accounts you follow can be in a custom feed. They are not told."
          emptyBody="Only accounts you follow are searched."
        />
      )}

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
  addButton: { margin: 16, paddingVertical: 11, borderRadius: 20, alignItems: 'center' },
  addText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  removeButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  removeText: { fontSize: 14, fontWeight: '600' },
});
