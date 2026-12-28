
import { Stack, useRouter } from 'expo-router';
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  useColorScheme,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Image,
  ImageSourcePropType,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import Segments from '@/components/Segments';
import ConfirmModal from '@/components/ConfirmModal';
import ComposeModal, { ComposeSubmission } from '@/components/ComposeModal';
import PostCard from '@/components/PostCard';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MastodonPost, MastodonAccount, SearchResponse } from '@/types/mastodon';
import { IconSymbol } from '@/components/IconSymbol';
import {
  getReplyTarget,
  getPublicTimeline,
  search,
  createPost,
  favourite,
  unfavourite,
  reblog,
  unreblog,
  bookmark,
  unbookmark,
  follow,
  unfollow,
  useQuoteSupport,
} from '@/lib/mastodon';

// Helper to resolve image sources
function resolveImageSource(source: string | number | ImageSourcePropType | undefined): ImageSourcePropType {
  if (!source) return { uri: '' };
  if (typeof source === 'string') return { uri: source };
  return source as ImageSourcePropType;
}

type ViewMode = 'public' | 'local';
type SearchType = 'accounts' | 'statuses' | 'hashtags';

const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: 'public', label: 'Public' },
  { value: 'local', label: 'Local' },
];

const SEARCH_TYPES: { value: SearchType; label: string }[] = [
  { value: 'statuses', label: 'Posts' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'hashtags', label: 'Hashtags' },
];

const SEARCH_PLACEHOLDER = 'Posts, accounts and hashtags';

function countResults(results: unknown[] | undefined): string {
  const count = results?.length ?? 0;
  if (count === 0) return 'No results';
  return count === 1 ? '1 result' : `${count} results`;
}

export default function ExploreScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const [posts, setPosts] = useState<MastodonPost[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [composeVisible, setComposeVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [replyToPost, setReplyToPost] = useState<MastodonPost | undefined>(undefined);
  const [quotingPost, setQuotingPost] = useState<MastodonPost | undefined>(undefined);

  // Hidden entirely on servers older than 4.4, which accept the request and
  // drop the quote, posting the comment with nothing attached.
  const quoteSupported = useQuoteSupport();
  const [viewMode, setViewMode] = useState<ViewMode>('public');
  /** Whether search has taken over from the timeline. */
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<SearchType>('statuses');
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const isDark = colorScheme === 'dark';
  const theme = isDark ? colors.dark : colors.light;

  useEffect(() => {
    console.log('ExploreScreen mounted, loading public timeline');
    loadPublicTimeline();
  }, []);

  const loadPublicTimeline = useCallback(async (maxId?: string, local: boolean = false) => {
    try {
      console.log('Loading public timeline', local ? '(local)' : '(federated)', maxId ? `with maxId: ${maxId}` : '');
      if (!maxId) {
        setLoading(true);
        setHasMore(true);
      } else {
        setLoadingMore(true);
      }
      const response = await getPublicTimeline(maxId, local);
      console.log(`Loaded ${response.posts.length} posts from public timeline`);

      if (response.posts.length === 0) {
        setHasMore(false);
      }

      if (maxId) {
        setPosts((prev) => [...prev, ...response.posts]);
      } else {
        setPosts(response.posts);
      }
      setSearchResults(null);
    } catch (error: any) {
      console.error('Failed to load public timeline:', error);
      setErrorMessage(error.message || 'Failed to load timeline');
      setErrorModalVisible(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, []);

  const runSearch = async (query: string, type: SearchType) => {
    if (!query.trim()) return;

    setLoading(true);
    try {
      const response = await search(query, type);
      setSearchResults(response);
      setPosts(response.statuses || []);
      AccessibilityInfo.announceForAccessibility(
        countResults(type === 'statuses' ? response.statuses : response[type])
      );
    } catch (error: any) {
      console.error('Failed to search:', error);
      setErrorMessage(error.message || 'Failed to search');
      setErrorModalVisible(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const startSearching = () => {
    if (searching) return;
    setSearching(true);
    setSearchResults(null);
    setPosts([]);
  };

  const handleQueryChange = (query: string) => {
    setSearchQuery(query);
    // Dictation and pasting can fill the field in without it being focused first.
    if (query) startSearching();
  };

  const stopSearching = () => {
    if (!searching) return;
    setSearching(false);
    setSearchQuery('');
    loadPublicTimeline(undefined, viewMode === 'local');
  };

  const handleSearchTypeChange = (type: SearchType) => {
    setSearchType(type);
    // What is there now is an answer to a different question.
    setSearchResults(null);
    setPosts([]);
    runSearch(searchQuery, type);
  };

  const handleViewModeChange = (mode: ViewMode) => {
    console.log('Changing view mode to:', mode);
    setViewMode(mode);
    loadPublicTimeline(undefined, mode === 'local');
  };

  // Quoting opens the same composer as a reply, but attaches the post
  // instead of answering it.
  const handleQuote = useCallback((post: MastodonPost) => {
    setReplyToPost(undefined);
    setQuotingPost(post);
    setComposeVisible(true);
  }, []);

  const handleReply = (postId: string) => {
    console.log('User tapped reply on post:', postId);
    const post = posts.find(p => p.id === postId);
    if (post) {
      console.log('Opening reply composer for:', post.account.username);
      setReplyToPost(post);
      setComposeVisible(true);
    }
  };

  // Errors are left to the composer, which shows them with the text still there.
  const handleSubmitPost = async (content: string, submission: ComposeSubmission) => {
    console.log('Submitting reply:', content, 'to post:', replyToPost?.id);

    // A quote has no post to reply to; what it quotes is in the submission.
    await createPost(content, {
      inReplyToId: replyToPost ? getReplyTarget(replyToPost).id : undefined,
      ...submission,
    });

    setComposeVisible(false);
    setReplyToPost(undefined);
    setQuotingPost(undefined);
  };

  const handleReblog = async (postId: string, currentState: boolean) => {
    console.log(`User tapped ${currentState ? 'unreblog' : 'reblog'} on post:`, postId);

    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, reblogged: !currentState, reblogsCount: (p.reblogsCount || 0) + (currentState ? -1 : 1) }
          : p
      )
    );

    try {
      if (currentState) {
        await unreblog(postId);
      } else {
        await reblog(postId);
      }
      console.log('Reblog action completed');
    } catch (error: any) {
      console.error('Failed to reblog:', error);
      // Rollback
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, reblogged: currentState, reblogsCount: (p.reblogsCount || 0) + (currentState ? 1 : -1) }
            : p
        )
      );
      setErrorMessage(error.message || 'Failed to reblog');
      setErrorModalVisible(true);
    }
  };

  const handleFavourite = async (postId: string, currentState: boolean) => {
    console.log(`User tapped ${currentState ? 'unfavourite' : 'favourite'} on post:`, postId);

    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, favourited: !currentState, favouritesCount: (p.favouritesCount || 0) + (currentState ? -1 : 1) }
          : p
      )
    );

    try {
      if (currentState) {
        await unfavourite(postId);
      } else {
        await favourite(postId);
      }
      console.log('Favourite action completed');
    } catch (error: any) {
      console.error('Failed to favourite:', error);
      // Rollback
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, favourited: currentState, favouritesCount: (p.favouritesCount || 0) + (currentState ? 1 : -1) }
            : p
        )
      );
      setErrorMessage(error.message || 'Failed to favourite');
      setErrorModalVisible(true);
    }
  };

  const handleBookmark = async (postId: string, currentState: boolean) => {
    console.log(`User tapped ${currentState ? 'unbookmark' : 'bookmark'} on post:`, postId);

    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, bookmarked: !currentState }
          : p
      )
    );

    try {
      if (currentState) {
        await unbookmark(postId);
      } else {
        await bookmark(postId);
      }
      console.log('Bookmark action completed');
    } catch (error: any) {
      console.error('Failed to bookmark:', error);
      // Rollback
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, bookmarked: currentState }
            : p
        )
      );
      setErrorMessage(error.message || 'Failed to bookmark');
      setErrorModalVisible(true);
    }
  };

  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore || posts.length === 0 || searching) return;
    const lastPost = posts[posts.length - 1];
    if (lastPost) {
      loadPublicTimeline(lastPost.id, viewMode === 'local');
    }
  }, [loadingMore, hasMore, posts, viewMode, searching, loadPublicTimeline]);

  const footerComponent = useMemo(() => {
    if (!loadingMore) return null;
    return (
      <View style={{ paddingVertical: 20, alignItems: 'center' }}>
        <ActivityIndicator size="small" color={theme.text} />
      </View>
    );
  }, [loadingMore, theme.text]);

  const handleFollowAccount = async (accountId: string, currentState: boolean) => {
    console.log(`User tapped ${currentState ? 'unfollow' : 'follow'} account:`, accountId);

    try {
      if (currentState) {
        await unfollow(accountId);
      } else {
        await follow(accountId);
      }
      console.log('Follow action completed');

      // Update search results if present
      if (searchResults) {
        setSearchResults({
          ...searchResults,
          accounts: searchResults.accounts.map(acc =>
            acc.id === accountId ? { ...acc, following: !currentState } : acc
          ),
        });
      }
    } catch (error: any) {
      console.error('Failed to follow/unfollow:', error);
      setErrorMessage(error.message || 'Failed to follow/unfollow');
      setErrorModalVisible(true);
    }
  };

  const renderAccount = ({ item }: { item: MastodonAccount }) => (
    <View
      style={[styles.accountCard, { backgroundColor: theme.card, borderColor: theme.border }]}
    >
      <TouchableOpacity
        style={styles.accountIdentity}
        onPress={() => router.push(`/account/${item.id}` as any)}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`${item.displayName || item.username}, @${item.acct}`}
        accessibilityHint="Double tap to open this profile"
      >
        <Image
          source={resolveImageSource(item.avatar)}
          style={styles.accountAvatar}
          accessible={false}
          importantForAccessibility="no"
        />
        <View style={styles.accountInfo}>
          <Text
            style={[styles.accountDisplayName, { color: theme.text }]}
            numberOfLines={1}
            accessible={false}
          >
            {item.displayName || item.username}
          </Text>
          <Text
            style={[styles.accountUsername, { color: theme.textSecondary }]}
            numberOfLines={1}
            accessible={false}
          >
            @{item.acct}
          </Text>
          {item.note ? (
            <Text
              style={[styles.accountNote, { color: theme.textSecondary }]}
              numberOfLines={2}
              accessible={false}
            >
              {item.note.replace(/<[^>]*>/g, '')}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        style={[
          styles.followButton,
          { 
            backgroundColor: item.following ? 'transparent' : theme.primary,
            borderColor: theme.primary,
            borderWidth: item.following ? 1 : 0,
          }
        ]}
        onPress={() => handleFollowAccount(item.id, item.following || false)}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={item.following ? `Unfollow ${item.displayName || item.username}` : `Follow ${item.displayName || item.username}`}
      >
        <Text style={[styles.followButtonText, { color: item.following ? theme.primary : '#fff' }]}>
          {item.following ? 'Following' : 'Follow'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'Explore',
          headerShown: true,
          // A search field makes this see-through, with the content underneath it.
          headerTransparent: false,
          // The system's own search field, under the title.
          headerSearchBarOptions:
            Platform.OS === 'ios'
              ? {
                  placeholder: SEARCH_PLACEHOLDER,
                  placement: 'stacked',
                  hideWhenScrolling: false,
                  // Moving the title out of the way would shift everything below.
                  hideNavigationBar: false,
                  autoCapitalize: 'none',
                  onFocus: startSearching,
                  onChangeText: event => handleQueryChange(event.nativeEvent.text),
                  onSearchButtonPress: event => runSearch(event.nativeEvent.text, searchType),
                  onCancelButtonPress: stopSearching,
                }
              : undefined,
        }}
      />

      {Platform.OS !== 'ios' && (
        <View
          style={[
            styles.searchContainer,
            { backgroundColor: theme.background, borderBottomColor: theme.border },
          ]}
        >
          <View style={[styles.searchBar, { backgroundColor: theme.card }]}>
            <IconSymbol
              ios_icon_name="magnifyingglass"
              android_material_icon_name="search"
              size={20}
              color={theme.textSecondary}
              style={{ marginRight: 8 }}
              accessible={false}
            />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder={SEARCH_PLACEHOLDER}
              placeholderTextColor={theme.textSecondary}
              value={searchQuery}
              onFocus={startSearching}
              onChangeText={handleQueryChange}
              onSubmitEditing={() => runSearch(searchQuery, searchType)}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Search"
            />
            {searching && (
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  stopSearching();
                }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="Cancel search"
              >
                <IconSymbol
                  ios_icon_name="xmark.circle.fill"
                  android_material_icon_name="cancel"
                  size={20}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {searching ? (
        <Segments options={SEARCH_TYPES} value={searchType} onChange={handleSearchTypeChange} />
      ) : (
        <Segments options={VIEW_MODES} value={viewMode} onChange={handleViewModeChange} />
      )}

      {/* Discovery shortcuts, above the timeline rather than inside search */}
      {!searching && (
        <View style={[styles.discoverRow, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            style={[styles.discoverChip, { borderColor: theme.border }]}
            onPress={() => router.push('/trends' as any)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Explore"
            accessibilityHint="Double tap to see popular hashtags, posts and links"
          >
            <IconSymbol
              ios_icon_name="chart.line.uptrend.xyaxis"
              android_material_icon_name="trending-up"
              size={16}
              color={theme.primary}
              accessible={false}
            />
            <Text style={[styles.discoverChipText, { color: theme.text }]}>Explore</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.discoverChip, { borderColor: theme.border }]}
            onPress={() => router.push('/suggestions' as any)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Who to follow"
            accessibilityHint="Double tap to see accounts you might like"
          >
            <IconSymbol
              ios_icon_name="person.2"
              android_material_icon_name="people"
              size={16}
              color={theme.primary}
              accessible={false}
            />
            <Text style={[styles.discoverChipText, { color: theme.text }]}>Who to follow</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.text} accessibilityLabel="Loading" />
        </View>
      ) : searching && searchResults && searchType === 'hashtags' ? (
        <FlatList
          data={searchResults.hashtags}
          keyExtractor={(item) => item.name}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.hashtagRow, { borderBottomColor: theme.border }]}
              onPress={() => router.push(`/tag/${encodeURIComponent(item.name)}` as any)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Hashtag ${item.name}`}
              accessibilityHint="Double tap to see posts with this hashtag"
            >
              <Text style={[styles.hashtagName, { color: theme.text }]}>#{item.name}</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: theme.text }]}>No hashtags found</Text>
            </View>
          }
        />
      ) : searching && searchResults && searchType === 'accounts' ? (
        <FlatList
          data={searchResults.accounts}
          keyExtractor={(item) => item.id || item.username}
          renderItem={renderAccount}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: theme.text }]}>
                No accounts found
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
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
                console.log('User pulled to refresh');
                setRefreshing(true);
                if (searching) {
                  if (searchQuery.trim()) runSearch(searchQuery, searchType);
                  else setRefreshing(false);
                } else {
                  loadPublicTimeline(undefined, viewMode === 'local');
                }
              }}
              tintColor={theme.text}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <IconSymbol
                ios_icon_name="magnifyingglass"
                android_material_icon_name="search"
                size={64}
                color={theme.textSecondary}
                style={{ marginBottom: 16 }}
              />
              <Text style={[styles.emptyText, { color: theme.text }]}>
                {searching && !searchResults
                  ? 'Search for posts, accounts, or hashtags'
                  : 'No posts found'}
              </Text>
            </View>
          }
          contentContainerStyle={posts.length === 0 ? styles.emptyListContent : undefined}
          ListFooterComponent={footerComponent}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          removeClippedSubviews={true}
          maxToRenderPerBatch={10}
          windowSize={5}
        />
      )}

      <ComposeModal
        visible={composeVisible}
        onClose={() => {
          setComposeVisible(false);
          setReplyToPost(undefined);
          setQuotingPost(undefined);
        }}
        onSubmit={handleSubmitPost}
        replyToPost={replyToPost}
        quotingPost={quotingPost}
      />

      {/* Error Modal */}
      <ConfirmModal
        visible={errorModalVisible}
        title="Something went wrong"
        message={errorMessage}
        confirmLabel="OK"
        onConfirm={() => setErrorModalVisible(false)}
      />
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
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 4,
  },
  discoverRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  discoverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  discoverChipText: { fontSize: 13, fontWeight: '600' },
  hashtagRow: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  hashtagName: { fontSize: 17, fontWeight: '700' },
  accountIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  accountAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
  },
  accountInfo: {
    flex: 1,
  },
  accountDisplayName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  accountUsername: {
    fontSize: 14,
    marginBottom: 4,
  },
  accountNote: {
    fontSize: 14,
  },
  followButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  followButtonText: {
    fontSize: 14,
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
});
