import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { Stack } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import ComposeModal, { type ComposeSubmission } from '@/components/ComposeModal';
import ConfirmModal from '@/components/ConfirmModal';
import PostCard from '@/components/PostCard';
import {
  bookmark,
  createPost,
  favourite,
  getReplyTarget,
  reblog,
  unbookmark,
  unfavourite,
  unreblog,
  useQuoteSupport,
  type PageCursor,
} from '@/lib/mastodon';
import type { MastodonPost } from '@/types/mastodon';

interface KeptPostsProps {
  title: string;
  /** Fetch one page. Must not change between renders. */
  load: (cursor: PageCursor | null) => Promise<{ posts: MastodonPost[]; next: PageCursor | null }>;
  emptyText: string;
  /** What puts a post in this list, so that undoing it takes the post out again. */
  keptBy: 'favourited' | 'bookmarked';
}

/** A screen of posts you have kept: your saved posts, or your liked ones. */
export default function KeptPosts({ title, load, emptyText, keptBy }: KeptPostsProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  // Hidden on servers older than 4.4, which would drop the quote.
  const quoteSupported = useQuoteSupport();

  const [posts, setPosts] = useState<MastodonPost[]>([]);
  const [next, setNext] = useState<PageCursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [composing, setComposing] = useState<
    { replyTo?: MastodonPost; quoting?: MastodonPost } | null
  >(null);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const page = await load(null);
        if (cancelled) return;
        setPosts(page.posts);
        setNext(page.next);
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load these posts');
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
  }, [load, reloadToken]);

  const handleLoadMore = async () => {
    if (!next || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const page = await load(next);
      setPosts(prev => {
        const known = new Set(prev.map(p => p.id));
        return [...prev, ...page.posts.filter(p => !known.has(p.id))];
      });
      setNext(page.next);
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not load more posts');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  const update = useCallback((postId: string, change: (post: MastodonPost) => MastodonPost) => {
    setPosts(prev => prev.map(p => (p.id === postId ? change(p) : p)));
  }, []);

  /**
   * Flip one of the three marks at once, then tell the server. If that undoes
   * what put the post here it leaves the list, but only after the server agrees.
   */
  const toggle = useCallback(
    async (
      postId: string,
      was: boolean,
      mark: 'favourited' | 'reblogged' | 'bookmarked',
      count: 'favouritesCount' | 'reblogsCount' | null,
      send: (postId: string) => Promise<unknown>
    ) => {
      const set = (value: boolean) =>
        update(postId, p => ({
          ...p,
          [mark]: value,
          ...(count ? { [count]: Math.max(0, (p[count] ?? 0) + (value ? 1 : -1)) } : {}),
        }));

      set(!was);
      try {
        await send(postId);
        if (was && mark === keptBy) setPosts(prev => prev.filter(p => p.id !== postId));
      } catch (error: any) {
        set(was);
        setErrorMessage(error.message || 'That did not work');
      }
    },
    [update, keptBy]
  );

  const handleReblog = useCallback(
    (id: string, was: boolean) => toggle(id, was, 'reblogged', 'reblogsCount', was ? unreblog : reblog),
    [toggle]
  );
  const handleFavourite = useCallback(
    (id: string, was: boolean) =>
      toggle(id, was, 'favourited', 'favouritesCount', was ? unfavourite : favourite),
    [toggle]
  );
  const handleBookmark = useCallback(
    (id: string, was: boolean) => toggle(id, was, 'bookmarked', null, was ? unbookmark : bookmark),
    [toggle]
  );
  const handleReply = useCallback(
    (postId: string) => {
      const replyTo = posts.find(p => p.id === postId);
      if (replyTo) setComposing({ replyTo });
    },
    [posts]
  );
  const handleQuote = useCallback((quoting: MastodonPost) => setComposing({ quoting }), []);

  const handleSubmit = async (content: string, submission: ComposeSubmission) => {
    await createPost(content, {
      inReplyToId: composing?.replyTo ? getReplyTarget(composing.replyTo).id : undefined,
      ...submission,
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title, headerShown: true, headerBackTitle: 'Back' }} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <PostCard
              post={item}
              onReply={handleReply}
              onReblog={handleReblog}
              onFavourite={handleFavourite}
              onBookmark={handleBookmark}
              onQuote={quoteSupported ? handleQuote : undefined}
            />
          )}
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
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator style={styles.footer} size="small" color={theme.textSecondary} />
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={[styles.empty, { color: theme.text }]}>{emptyText}</Text>
            </View>
          }
          contentContainerStyle={posts.length === 0 ? styles.emptyContent : undefined}
        />
      )}

      <ComposeModal
        visible={composing !== null}
        onClose={() => setComposing(null)}
        onSubmit={handleSubmit}
        replyToPost={composing?.replyTo}
        quotingPost={composing?.quoting}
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
  empty: { fontSize: 16, textAlign: 'center' },
  emptyContent: { flexGrow: 1 },
  footer: { paddingVertical: 20 },
});
