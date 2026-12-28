import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useColorScheme } from 'react-native';
import { colors } from '@/styles/commonStyles';
import AccountList from '@/components/AccountList';
import ConfirmModal from '@/components/ConfirmModal';
import {
  follow,
  getAccountCache,
  getRelationships,
  unfollow,
  type PageCursor,
} from '@/lib/mastodon';
import type { MastodonAccount, MastodonRelationship } from '@/types/mastodon';

interface FollowAccountListProps {
  /** Fetch one page. Keep it stable between renders: a new one starts the list again. */
  load: (
    cursor: PageCursor | null
  ) => Promise<{ accounts: MastodonAccount[]; next: PageCursor | null }>;
  emptyTitle: string;
  emptyBody: string;
}

/** Accounts, page by page, each with a button to follow or unfollow them. */
export default function FollowAccountList({ load, emptyTitle, emptyBody }: FollowAccountListProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [accounts, setAccounts] = useState<MastodonAccount[]>([]);
  const [relationships, setRelationships] = useState<Record<string, MastodonRelationship>>({});
  const [next, setNext] = useState<PageCursor | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const loadingMoreRef = useRef(false);

  // Only decides what the buttons say, so the names don't wait for it.
  const loadRelationships = useCallback(async (page: MastodonAccount[]) => {
    if (page.length === 0) return;
    const found = await getRelationships(page.map(a => a.id)).catch(() => []);
    setRelationships(prev => ({ ...prev, ...Object.fromEntries(found.map(r => [r.id, r])) }));
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [me, page] = await Promise.all([getAccountCache(), load(null)]);
        if (cancelled) return;
        setMyId(me?.id ?? null);
        setAccounts(page.accounts);
        setNext(page.next);
        loadRelationships(page.accounts);
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load these accounts');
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
  }, [load, reloadToken, loadRelationships]);

  const handleLoadMore = async () => {
    if (!next || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const page = await load(next);
      setAccounts(prev => {
        const known = new Set(prev.map(a => a.id));
        return [...prev, ...page.accounts.filter(a => !known.has(a.id))];
      });
      setNext(page.next);
      loadRelationships(page.accounts);
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not load more accounts');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  const handleToggle = async (account: MastodonAccount) => {
    const current = relationships[account.id];
    const wasFollowing = !!current?.following || !!current?.requested;
    setBusyId(account.id);
    try {
      const updated = wasFollowing ? await unfollow(account.id) : await follow(account.id);
      setRelationships(prev => ({ ...prev, [account.id]: updated }));
    } catch (error: any) {
      setErrorMessage(error.message || (wasFollowing ? 'Could not unfollow' : 'Could not follow'));
    } finally {
      setBusyId(null);
    }
  };

  const renderAction = (account: MastodonAccount) => {
    const relationship = relationships[account.id];
    if (!relationship || account.id === myId) return null;

    const { following, requested } = relationship;
    const text = following ? 'Following' : requested ? 'Requested' : 'Follow';
    const label = following
      ? `Unfollow ${account.displayName}`
      : requested
        ? `Withdraw request to follow ${account.displayName}`
        : `Follow ${account.displayName}`;
    const filled = !following && !requested;

    return (
      <TouchableOpacity
        style={[
          styles.button,
          filled
            ? { backgroundColor: theme.primary, borderColor: theme.primary }
            : { borderColor: theme.border },
        ]}
        onPress={() => handleToggle(account)}
        disabled={busyId !== null}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: busyId !== null, busy: busyId === account.id }}
      >
        <Text style={[styles.buttonText, { color: filled ? '#FFFFFF' : theme.text }]}>{text}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <>
      <AccountList
        accounts={accounts}
        loading={loading}
        loadingMore={loadingMore}
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          setReloadToken(t => t + 1);
        }}
        onEndReached={handleLoadMore}
        emptyTitle={emptyTitle}
        emptyBody={emptyBody}
        renderActions={renderAction}
      />
      <ConfirmModal
        visible={!!errorMessage}
        title="Something went wrong"
        message={errorMessage}
        confirmLabel="OK"
        onConfirm={() => setErrorMessage('')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  buttonText: { fontSize: 14, fontWeight: '600' },
});
