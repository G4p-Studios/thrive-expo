import React, { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import AccountList from '@/components/AccountList';
import AddAccountsModal from '@/components/AddAccountsModal';
import ActionSheet, { type ActionSheetItem } from '@/components/ActionSheet';
import CollectionForm from '@/components/CollectionForm';
import { countAccounts } from '@/components/CollectionRow';
import ConfirmModal from '@/components/ConfirmModal';
import ReportModal from '@/components/ReportModal';
import {
  COLLECTION_MAX_ACCOUNTS,
  addAccountToCollection,
  deleteCollection,
  follow,
  getAccountCache,
  getCollection,
  getRelationships,
  leaveCollection,
  removeCollectionItem,
  stripHtml,
  unfollow,
  updateCollection,
  verifyCredentials,
  type CollectionInput,
} from '@/lib/mastodon';
import type { MastodonAccount, MastodonCollection, MastodonRelationship } from '@/types/mastodon';

type Confirming = 'delete' | 'leave' | null;

export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [collection, setCollection] = useState<MastodonCollection | null>(null);
  const [accounts, setAccounts] = useState<Record<string, MastodonAccount>>({});
  const [relationships, setRelationships] = useState<Record<string, MastodonRelationship>>({});
  const [myId, setMyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);

  const [menuVisible, setMenuVisible] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    (async () => {
      try {
        const [me, result] = await Promise.all([
          getAccountCache().then(cached => cached ?? verifyCredentials()),
          getCollection(id),
        ]);
        if (cancelled) return;
        setMyId(me.id);
        setCollection(result.collection);
        setAccounts(Object.fromEntries(result.accounts.map(a => [a.id, a])));

        // Only decides what the follow buttons say, so the screen can show first.
        const others = result.accounts.map(a => a.id).filter(accountId => accountId !== me.id);
        if (others.length > 0) {
          const found = await getRelationships(others).catch(() => []);
          if (!cancelled) setRelationships(Object.fromEntries(found.map(r => [r.id, r])));
        }
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load this collection');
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

  const setItems = useCallback(
    (update: (items: MastodonCollection['items']) => MastodonCollection['items']) => {
      setCollection(prev => {
        if (!prev) return prev;
        const items = update(prev.items);
        return { ...prev, items, itemCount: items.length };
      });
    },
    []
  );

  const isMine = !!collection && collection.accountId === myId;
  const owner = collection ? accounts[collection.accountId] : undefined;
  // Waiting for an answer still counts as being in it; refused or withdrawn doesn't.
  const items = (collection?.items ?? []).filter(
    item => item.state === 'accepted' || item.state === 'pending'
  );
  const members = items
    .map(item => (item.accountId ? accounts[item.accountId] : undefined))
    .filter((account): account is MastodonAccount => !!account);
  const myItem = isMine ? undefined : items.find(item => item.accountId === myId);
  const isFull = items.length >= COLLECTION_MAX_ACCOUNTS;

  const handleAdd = async (account: MastodonAccount) => {
    if (!collection) return;
    const item = await addAccountToCollection(collection.id, account.id);
    setAccounts(prev => ({ ...prev, [account.id]: account }));
    setItems(prev => [...prev, item]);
  };

  const handleRemove = async (account: MastodonAccount) => {
    const item = items.find(i => i.accountId === account.id);
    if (!collection || !item) return;
    setBusyAccountId(account.id);
    try {
      await removeCollectionItem(collection.id, item.id);
      setItems(prev => prev.filter(i => i.id !== item.id));
      AccessibilityInfo.announceForAccessibility(`Removed ${account.displayName}`);
    } catch (error: any) {
      setErrorMessage(error.message || `Could not remove ${account.displayName}`);
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleToggleFollow = async (account: MastodonAccount) => {
    const current = relationships[account.id];
    const wasFollowing = !!current?.following || !!current?.requested;
    setBusyAccountId(account.id);
    try {
      const updated = wasFollowing ? await unfollow(account.id) : await follow(account.id);
      setRelationships(prev => ({ ...prev, [account.id]: updated }));
    } catch (error: any) {
      setErrorMessage(error.message || (wasFollowing ? 'Could not unfollow' : 'Could not follow'));
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleSave = async (input: CollectionInput) => {
    if (!collection) return;
    const updated = await updateCollection(collection.id, input);
    // Keep the accounts already here; only the details changed.
    setCollection({ ...updated, items: collection.items, itemCount: collection.itemCount });
    setEditing(false);
  };

  const handleConfirm = async () => {
    if (!collection) return;
    setConfirmBusy(true);
    try {
      if (confirming === 'delete') await deleteCollection(collection.id);
      else if (myItem) await leaveCollection(collection.id, myItem.id);
      setConfirming(null);
      router.back();
    } catch (error: any) {
      setConfirming(null);
      setErrorMessage(error.message || 'That did not work');
    } finally {
      setConfirmBusy(false);
    }
  };

  const menuItems: ActionSheetItem[] = [];
  if (collection?.url) {
    const url = collection.url;
    menuItems.push({
      key: 'share',
      label: 'Share',
      hint: 'Send a link to this collection',
      ios: 'square.and.arrow.up',
      android: 'share',
      onPress: () => Share.share({ url, message: url }),
    });
  }
  if (isMine) {
    menuItems.push(
      {
        key: 'edit',
        label: 'Edit details',
        hint: 'Change the name, the description, or whether it shows on your profile',
        ios: 'pencil',
        android: 'edit',
        onPress: () => setEditing(true),
      },
      {
        key: 'delete',
        label: 'Delete collection',
        hint: 'The accounts in it are not affected',
        ios: 'trash',
        android: 'delete',
        destructive: true,
        onPress: () => setConfirming('delete'),
      }
    );
  } else if (collection) {
    if (myItem) {
      menuItems.push({
        key: 'leave',
        label: 'Remove me',
        hint: 'Take yourself out of this collection',
        ios: 'person.badge.minus',
        android: 'person-remove',
        destructive: true,
        onPress: () => setConfirming('leave'),
      });
    }
    if (owner) {
      menuItems.push({
        key: 'report',
        label: 'Report collection',
        hint: 'Send this collection to the moderators for review',
        ios: 'flag',
        android: 'flag',
        destructive: true,
        onPress: () => setReporting(true),
      });
    }
  }

  const renderAction = (account: MastodonAccount) => {
    if (account.id === myId) return null;

    const relationship = relationships[account.id];
    const following = !!relationship?.following;
    const requested = !!relationship?.requested;
    const filled = !isMine && !following && !requested;
    const text = isMine ? 'Remove' : following ? 'Following' : requested ? 'Requested' : 'Follow';
    const label = isMine
      ? `Remove ${account.displayName}`
      : following
        ? `Unfollow ${account.displayName}`
        : requested
          ? `Withdraw request to follow ${account.displayName}`
          : `Follow ${account.displayName}`;

    return (
      <TouchableOpacity
        style={[
          styles.rowButton,
          filled
            ? { backgroundColor: theme.primary, borderColor: theme.primary }
            : { borderColor: theme.border },
        ]}
        onPress={() => (isMine ? handleRemove(account) : handleToggleFollow(account))}
        disabled={busyAccountId !== null}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: busyAccountId !== null, busy: busyAccountId === account.id }}
      >
        <Text style={[styles.rowButtonText, { color: filled ? '#FFFFFF' : theme.text }]}>{text}</Text>
      </TouchableOpacity>
    );
  };

  const description = collection?.description ? stripHtml(collection.description).trim() : '';

  const header = collection ? (
    <View style={[styles.header, { borderBottomColor: theme.border }]}>
      <Text style={[styles.name, { color: theme.text }]} accessibilityRole="header">
        {collection.name}
      </Text>
      {description ? (
        <Text style={[styles.description, { color: theme.text }]}>{description}</Text>
      ) : null}
      <Text style={[styles.details, { color: theme.textSecondary }]}>
        {countAccounts(items.length)}
        {collection.tag ? `, #${collection.tag}` : ''}
        {collection.discoverable ? '' : ', not shown on profile'}
      </Text>
      {owner && !isMine ? (
        <TouchableOpacity
          onPress={() => router.push(`/account/${owner.id}` as any)}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`Made by ${owner.displayName}`}
          accessibilityHint="Double tap to open their profile"
        >
          <Text style={[styles.details, { color: theme.primary }]}>Made by {owner.displayName}</Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.headerButtons}>
        {isMine && (
          <TouchableOpacity
            style={[
              styles.headerButton,
              { backgroundColor: theme.primary, borderColor: theme.primary },
              isFull && styles.disabled,
            ]}
            onPress={() => setAdding(true)}
            disabled={isFull}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={isFull ? 'Add accounts, collection is full' : 'Add accounts'}
            accessibilityState={{ disabled: isFull }}
          >
            <Text style={[styles.rowButtonText, styles.white]}>
              {isFull ? 'Full' : 'Add accounts'}
            </Text>
          </TouchableOpacity>
        )}
        {menuItems.length > 0 && (
          <TouchableOpacity
            style={[styles.headerButton, { borderColor: theme.border }]}
            onPress={() => setMenuVisible(true)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="More actions"
          >
            <Text style={[styles.rowButtonText, { color: theme.text }]}>More</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  ) : undefined;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Collection', headerShown: true, headerBackTitle: 'Back' }} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : (
        <AccountList
          accounts={members}
          loading={false}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            setReloadToken(t => t + 1);
          }}
          header={header}
          emptyTitle={collection ? 'No accounts yet' : 'Collection not found'}
          emptyBody={isMine ? 'Use Add accounts to put somebody in it.' : ''}
          renderActions={renderAction}
        />
      )}

      <ActionSheet
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        title={collection?.name}
        items={menuItems}
      />

      {editing && collection && (
        <CollectionForm collection={collection} onSubmit={handleSave} onClose={() => setEditing(false)} />
      )}

      {adding && (
        <AddAccountsModal
          memberIds={new Set(members.map(m => m.id))}
          onAdd={handleAdd}
          onClose={() => setAdding(false)}
          // Unknown on servers that don't say, in which case let the server decide.
          isAllowed={account => account.canBeFeatured !== false}
          note="People choose whether they can be added to collections. They are told when you add them."
          emptyBody="Try their full handle, such as @name@server."
        />
      )}

      {owner && collection && (
        <ReportModal
          visible={reporting}
          onClose={() => setReporting(false)}
          account={owner}
          collectionId={collection.id}
        />
      )}

      <ConfirmModal
        visible={confirming !== null}
        title={confirming === 'delete' ? 'Delete this collection?' : 'Remove yourself?'}
        message={
          confirming === 'delete'
            ? 'It will be gone for good. The accounts in it are not affected, and you keep following anyone you follow.'
            : 'You will no longer appear in this collection.'
        }
        confirmLabel={confirming === 'delete' ? 'Delete' : 'Remove me'}
        destructive
        busy={confirmBusy}
        onConfirm={handleConfirm}
        onCancel={() => setConfirming(null)}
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { padding: 16, gap: 6, borderBottomWidth: 1 },
  name: { fontSize: 22, fontWeight: '700' },
  description: { fontSize: 15, lineHeight: 21 },
  details: { fontSize: 14, lineHeight: 20 },
  headerButtons: { flexDirection: 'row', gap: 10, marginTop: 10 },
  headerButton: { flex: 1, paddingVertical: 10, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  rowButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  rowButtonText: { fontSize: 14, fontWeight: '600' },
  white: { color: '#FFFFFF' },
  disabled: { opacity: 0.5 },
});
