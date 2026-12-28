import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { Stack } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import AccountList from '@/components/AccountList';
import { getBlockedAccounts, unblockAccount, type PageCursor } from '@/lib/mastodon';
import type { MastodonAccount } from '@/types/mastodon';

export default function BlockedAccountsScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? colors.dark : colors.light;

  const [accounts, setAccounts] = useState<MastodonAccount[]>([]);
  const [cursor, setCursor] = useState<PageCursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await getBlockedAccounts();
        if (cancelled) return;
        setAccounts(response.accounts);
        setCursor(response.next);
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load blocked accounts');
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

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;

    setLoadingMore(true);
    try {
      const response = await getBlockedAccounts(cursor);
      setAccounts(prev => [...prev, ...response.accounts]);
      setCursor(response.next);
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not load more');
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore]);

  const handleUnblock = useCallback(async (account: MastodonAccount) => {
    setPendingId(account.id);
    try {
      await unblockAccount(account.id);
      // Dropping the row is the whole point of the screen, so do it locally
      // rather than re-fetching the whole list.
      setAccounts(prev => prev.filter(a => a.id !== account.id));
    } catch (error: any) {
      setErrorMessage(error.message || `Could not unblock @${account.acct}`);
    } finally {
      setPendingId(null);
    }
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{ title: 'Blocked accounts', headerShown: true, headerBackTitle: 'Back' }}
      />

      <AccountList
        accounts={accounts}
        loading={loading}
        loadingMore={loadingMore}
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          setReloadToken(t => t + 1);
        }}
        onEndReached={loadMore}
        emptyTitle="No blocked accounts"
        emptyBody="Accounts you block will appear here, so you can undo it later."
        renderActions={account => (
          <TouchableOpacity
            style={[styles.button, { borderColor: theme.border }]}
            onPress={() => handleUnblock(account)}
            disabled={pendingId === account.id}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={`Unblock ${account.displayName || account.username}`}
            accessibilityHint="Double tap to let them follow you and see your posts again"
            accessibilityState={{ disabled: pendingId === account.id }}
          >
            {pendingId === account.id ? (
              <ActivityIndicator size="small" color={theme.textSecondary} />
            ) : (
              <Text style={[styles.buttonText, { color: theme.text }]}>Unblock</Text>
            )}
          </TouchableOpacity>
        )}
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
  button: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minWidth: 84,
    alignItems: 'center',
  },
  buttonText: { fontSize: 14, fontWeight: '600' },
});
