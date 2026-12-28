
import React, { useState, useEffect, useCallback } from 'react';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  AccessibilityInfo,
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  useColorScheme,
  RefreshControl,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import ComposeModal, { ComposeSubmission } from '@/components/ComposeModal';
import PostCard from '@/components/PostCard';
import ReportModal from '@/components/ReportModal';
import ActionSheet from '@/components/ActionSheet';
import ConfirmModal from '@/components/ConfirmModal';
import {
  getReplyTarget,
  getAccountCache,
  editPost,
  deletePost,
  pinPost,
  unpinPost,
  translatePost,
  getPost,
  getPostContext,
  createPost,
  favourite,
  unfavourite,
  reblog,
  unreblog,
  bookmark,
  unbookmark,
  useQuoteSupport,
} from '@/lib/mastodon';
import { MastodonPost } from '@/types/mastodon';
import type { MastodonTranslation } from '@/lib/mastodon';
import { IconSymbol } from '@/components/IconSymbol';

interface ThreadItem {
  post: MastodonPost;
  isMain: boolean;
}

export default function PostDetailScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [threadItems, setThreadItems] = useState<ThreadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [composeVisible, setComposeVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [replyToPost, setReplyToPost] = useState<MastodonPost | undefined>(undefined);
  const [quotingPost, setQuotingPost] = useState<MastodonPost | undefined>(undefined);
  const [editingPost, setEditingPost] = useState<MastodonPost | undefined>(undefined);

  // Hidden entirely on servers older than 4.4, which accept the request and
  // drop the quote, posting the comment with nothing attached.
  const quoteSupported = useQuoteSupport();

  const handleQuote = useCallback((post: MastodonPost) => {
    setReplyToPost(undefined);
    setEditingPost(undefined);
    setQuotingPost(post);
    setComposeVisible(true);
  }, []);
  const [currentAccountId, setCurrentAccountId] = useState<string | undefined>(undefined);
  const [reportTarget, setReportTarget] = useState<MastodonPost | undefined>(undefined);
  const [menuTargetId, setMenuTargetId] = useState<string | undefined>(undefined);
  const [deletingId, setDeletingId] = useState<string | undefined>(undefined);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [translations, setTranslations] = useState<Record<string, MastodonTranslation>>({});

  const isDark = colorScheme === 'dark';
  const theme = isDark ? colors.dark : colors.light;

  // Needed to decide whether the main post is ours and therefore editable.
  useEffect(() => {
    getAccountCache()
      .then(account => setCurrentAccountId(account?.id))
      .catch(() => {
        // Without it we simply don't offer editing.
      });
  }, []);

  const loadThread = useCallback(async () => {
    if (!id) return;
    try {
      const [post, context] = await Promise.all([
        getPost(id),
        getPostContext(id),
      ]);

      const items: ThreadItem[] = [
        ...context.ancestors.map(p => ({ post: p, isMain: false })),
        { post, isMain: true },
        ...context.descendants.map(p => ({ post: p, isMain: false })),
      ];
      setThreadItems(items);
    } catch (error: any) {
      setErrorMessage(error.message || 'Failed to load post');
      setErrorModalVisible(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    loadThread();
  }, [loadThread]);

  const updatePost = useCallback((postId: string, updater: (p: MastodonPost) => MastodonPost) => {
    setThreadItems(prev =>
      prev.map(item =>
        item.post.id === postId ? { ...item, post: updater(item.post) } : item
      )
    );
  }, []);

  const handleReply = useCallback((postId: string) => {
    const item = threadItems.find(i => i.post.id === postId);
    if (item) {
      setEditingPost(undefined);
      setReplyToPost(item.post);
      setComposeVisible(true);
    }
  }, [threadItems]);

  const handleEdit = useCallback((postId: string) => {
    const item = threadItems.find(i => i.post.id === postId);
    if (item) {
      setReplyToPost(undefined);
      setEditingPost(item.post);
      setComposeVisible(true);
    }
  }, [threadItems]);

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleteBusy(true);
    try {
      await deletePost(deletingId);
      setDeletingId(undefined);
      AccessibilityInfo.announceForAccessibility('Post deleted');
      // Without the post this screen is about, there is nothing left to show.
      if (deletingId === id) router.back();
      else setThreadItems(prev => prev.filter(item => item.post.id !== deletingId));
    } catch (error: any) {
      setDeletingId(undefined);
      setErrorMessage(error.message || 'Could not delete that post');
      setErrorModalVisible(true);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleTogglePin = async (post: MastodonPost) => {
    try {
      const updated = post.pinned ? await unpinPost(post.id) : await pinPost(post.id);
      updatePost(post.id, p => ({ ...p, pinned: updated.pinned ?? !post.pinned }));
      AccessibilityInfo.announceForAccessibility(
        post.pinned ? 'Unpinned from your profile' : 'Pinned to your profile'
      );
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not change the pin');
      setErrorModalVisible(true);
    }
  };

  const handleTranslate = useCallback(async (postId: string) => {
    try {
      const result = await translatePost(postId);
      setTranslations(prev => ({ ...prev, [postId]: result }));
    } catch (error: any) {
      // Instances without a translation service configured answer 404.
      setErrorMessage(
        error?.status === 404
          ? 'This server does not offer translation.'
          : error.message || 'Could not translate that post'
      );
      setErrorModalVisible(true);
    }
  }, []);

  const handleReport = useCallback((postId: string) => {
    const item = threadItems.find(i => i.post.id === postId);
    if (item) {
      // Boosts are reported against the original post and its author.
      setReportTarget(getReplyTarget(item.post));
    }
  }, [threadItems]);

  const handleSubmitPost = async (content: string, submission: ComposeSubmission) => {
    try {
      if (editingPost) {
        await editPost(editingPost.id, content, {
          mediaIds: submission.mediaIds,
          sensitive: submission.sensitive,
          spoilerText: submission.spoilerText,
        });
      } else {
        await createPost(content, {
          inReplyToId: replyToPost ? getReplyTarget(replyToPost).id : undefined,
          ...submission,
        });
      }
      setComposeVisible(false);
      setReplyToPost(undefined);
      setQuotingPost(undefined);
      setEditingPost(undefined);
      loadThread();
    } catch (error: any) {
      setErrorMessage(error.message || 'Failed to post');
      setErrorModalVisible(true);
    }
  };

  const handleReblog = useCallback(async (postId: string, currentState: boolean) => {
    updatePost(postId, p => ({
      ...p,
      reblogged: !currentState,
      reblogsCount: (p.reblogsCount || 0) + (currentState ? -1 : 1),
    }));
    try {
      if (currentState) {
        await unreblog(postId);
      } else {
        await reblog(postId);
      }
    } catch (error: any) {
      updatePost(postId, p => ({
        ...p,
        reblogged: currentState,
        reblogsCount: (p.reblogsCount || 0) + (currentState ? 1 : -1),
      }));
      setErrorMessage(error.message || 'Failed to reblog');
      setErrorModalVisible(true);
    }
  }, [updatePost]);

  const handleFavourite = useCallback(async (postId: string, currentState: boolean) => {
    updatePost(postId, p => ({
      ...p,
      favourited: !currentState,
      favouritesCount: (p.favouritesCount || 0) + (currentState ? -1 : 1),
    }));
    try {
      if (currentState) {
        await unfavourite(postId);
      } else {
        await favourite(postId);
      }
    } catch (error: any) {
      updatePost(postId, p => ({
        ...p,
        favourited: currentState,
        favouritesCount: (p.favouritesCount || 0) + (currentState ? 1 : -1),
      }));
      setErrorMessage(error.message || 'Failed to favourite');
      setErrorModalVisible(true);
    }
  }, [updatePost]);

  const handleBookmark = useCallback(async (postId: string, currentState: boolean) => {
    updatePost(postId, p => ({ ...p, bookmarked: !currentState }));
    try {
      if (currentState) {
        await unbookmark(postId);
      } else {
        await bookmark(postId);
      }
    } catch (error: any) {
      updatePost(postId, p => ({ ...p, bookmarked: currentState }));
      setErrorMessage(error.message || 'Failed to bookmark');
      setErrorModalVisible(true);
    }
  }, [updatePost]);

  const handlePostPress = useCallback((postId: string) => {
    if (postId !== id) {
      router.push(`/post/${postId}` as any);
    }
  }, [id, router]);

  const renderItem = useCallback(({ item }: { item: ThreadItem }) => {
    // Only our own posts can be edited, and boosts are edited at the source.
    const canEdit =
      !!currentAccountId && !item.post.reblog && item.post.account.id === currentAccountId;

    return (
      <View style={item.isMain ? [styles.mainPost, { borderLeftColor: theme.primary }] : undefined}>
        <PostCard
          post={item.post}
          onReply={handleReply}
          onReblog={handleReblog}
          onFavourite={handleFavourite}
          onBookmark={handleBookmark}
          onQuote={quoteSupported ? handleQuote : undefined}
          onPress={handlePostPress}
          translation={translations[item.post.id]}
          readHandles
        />
        {/* Secondary actions sit behind a menu so Report isn't a stray tap
            away from reply and boost. */}
        {currentAccountId && (
          <View style={styles.ownerActions}>
            <TouchableOpacity
              style={[styles.smallButton, { borderColor: theme.border }]}
              onPress={() => setMenuTargetId(item.post.id)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="More actions"
              accessibilityHint={
                canEdit
                  ? 'Double tap for options including editing, pinning or deleting this post'
                  : 'Double tap for options including reporting this post'
              }
            >
              <IconSymbol
                ios_icon_name="ellipsis"
                android_material_icon_name="more-horiz"
                size={16}
                color={theme.textSecondary}
                accessible={false}
              />
              <Text style={[styles.smallButtonText, { color: theme.textSecondary }]}>More</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }, [handleReply, handleReblog, handleFavourite, handleBookmark, quoteSupported, handleQuote, handlePostPress, currentAccountId, translations, theme.primary, theme.border, theme.textSecondary]);

  const menuPost = threadItems.find(i => i.post.id === menuTargetId)?.post;
  const menuIsOwn =
    !!menuPost && !!currentAccountId && !menuPost.reblog && menuPost.account.id === currentAccountId;

  const menuItems = menuPost
    ? [
        // Offered for anything not already translated; servers without a
        // translation service answer 404, which is surfaced as a message.
        ...(translations[menuPost.id]
          ? []
          : [
              {
                key: 'translate',
                label: 'Translate',
                hint: 'Show this post in your own language',
                ios: 'character.bubble',
                android: 'translate',
                onPress: () => handleTranslate(menuPost.id),
              },
            ]),
        ...(menuPost.favouritesCount > 0
          ? [
              {
                key: 'liked-by',
                label: 'Who liked this',
                ios: 'heart',
                android: 'favorite-border',
                onPress: () => router.push(`/accounts/liked-by?id=${menuPost.id}` as any),
              },
            ]
          : []),
        ...(menuPost.reblogsCount > 0
          ? [
              {
                key: 'boosted-by',
                label: 'Who boosted this',
                ios: 'arrow.2.squarepath',
                android: 'repeat',
                onPress: () => router.push(`/accounts/boosted-by?id=${menuPost.id}` as any),
              },
            ]
          : []),
        ...(menuPost.editedAt
          ? [
              {
                key: 'history',
                label: 'Edit history',
                hint: 'See what this post used to say',
                ios: 'clock.arrow.circlepath',
                android: 'history',
                onPress: () => router.push(`/post-history/${menuPost.id}` as any),
              },
            ]
          : []),
        // Mastodon only pins posts that anyone, or all your followers, can see.
        ...(menuIsOwn && menuPost.visibility !== 'direct'
          ? [
              {
                key: 'pin',
                label: menuPost.pinned ? 'Unpin from profile' : 'Pin to profile',
                hint: menuPost.pinned
                  ? 'Take this post off the top of your profile'
                  : 'Keep this post at the top of your profile',
                ios: menuPost.pinned ? 'pin.slash' : 'pin',
                android: 'push-pin',
                onPress: () => handleTogglePin(menuPost),
              },
            ]
          : []),
        ...(menuIsOwn
          ? [
              {
                key: 'edit',
                label: 'Edit post',
                hint: 'Change the text or content warning',
                ios: 'pencil',
                android: 'edit',
                onPress: () => handleEdit(menuPost.id),
              },
              {
                key: 'delete',
                label: 'Delete post',
                hint: 'Remove this post for good',
                ios: 'trash',
                android: 'delete',
                destructive: true,
                onPress: () => setDeletingId(menuPost.id),
              },
            ]
          : [
              {
                key: 'report',
                label: 'Report post',
                hint: 'Send this post to the moderators for review',
                ios: 'flag',
                android: 'flag',
                destructive: true,
                onPress: () => handleReport(menuPost.id),
              },
            ]),
      ]
    : [];

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen
          options={{
            title: 'Post',
            headerShown: true,
            headerBackTitle: 'Back',
          }}
        />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'Post',
          headerShown: true,
          headerBackTitle: 'Back',
        }}
      />

      <FlatList
        data={threadItems}
        keyExtractor={(item) => item.post.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadThread();
            }}
            tintColor={theme.text}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyText, { color: theme.text }]}>
              Post not found.
            </Text>
          </View>
        }
        contentContainerStyle={threadItems.length === 0 ? styles.emptyListContent : undefined}
      />

      <ComposeModal
        visible={composeVisible}
        onClose={() => {
          setComposeVisible(false);
          setReplyToPost(undefined);
          setQuotingPost(undefined);
          setEditingPost(undefined);
        }}
        onSubmit={handleSubmitPost}
        replyToPost={replyToPost}
        quotingPost={quotingPost}
        editingPost={editingPost}
      />

      <ActionSheet
        visible={!!menuTargetId}
        onClose={() => setMenuTargetId(undefined)}
        title={menuIsOwn ? 'Your post' : `Post by @${menuPost?.account.acct ?? ''}`}
        items={menuItems}
      />

      <ConfirmModal
        visible={!!deletingId}
        title="Delete this post?"
        message="It will be gone for good, along with its likes and boosts. Replies to it stay."
        confirmLabel="Delete"
        destructive
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeletingId(undefined)}
      />

      {reportTarget && (
        <ReportModal
          visible={!!reportTarget}
          onClose={() => setReportTarget(undefined)}
          account={reportTarget.account}
          post={reportTarget}
        />
      )}

      {/* Error Modal */}
      <Modal
        visible={errorModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setErrorModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <IconSymbol
              ios_icon_name="exclamationmark.triangle"
              android_material_icon_name="error"
              size={48}
              color={theme.error}
              style={{ marginBottom: 16 }}
            />
            <Text style={[styles.modalTitle, { color: theme.text }]}>Error</Text>
            <Text style={[styles.modalMessage, { color: theme.text }]}>
              {errorMessage}
            </Text>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: theme.primary }]}
              onPress={() => setErrorModalVisible(false)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="OK"
            >
              <Text style={styles.modalButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  mainPost: {
    borderLeftWidth: 3,
  },
  ownerActions: {
    flexDirection: 'row',
    gap: 8,
    marginLeft: 16,
  },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginLeft: 16,
    marginTop: -4,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 14,
  },
  smallButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '80%',
    maxWidth: 400,
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  modalMessage: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalButton: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
  },
  modalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
