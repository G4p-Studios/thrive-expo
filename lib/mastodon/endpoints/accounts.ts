import { get, post, patch, getPaginated, sendForm, type PageCursor, type UploadFile } from '../client';
import { mapAccount, mapPost, mapRelationship } from '../mappers';
import { getInstanceUrl, setAccountCache } from '../storage';
import type { MastodonAccount, MastodonPost, MastodonRelationship } from '@/types/mastodon';

/**
 * Verify credentials and get the current user's account
 */
export async function verifyCredentials(): Promise<MastodonAccount> {
  const instanceUrl = await getInstanceUrl() || '';
  const raw = await get<any>('/api/v1/accounts/verify_credentials');
  return mapAccount(raw, instanceUrl);
}

/**
 * Get a specific account by ID
 */
export async function getAccount(accountId: string): Promise<MastodonAccount> {
  const instanceUrl = await getInstanceUrl() || '';
  const raw = await get<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}`);
  return mapAccount(raw, instanceUrl);
}

interface AccountStatusesResponse {
  posts: MastodonPost[];
  nextMaxId: string | null;
}

/**
 * Get statuses posted by a specific account
 */
export async function getAccountStatuses(
  accountId: string,
  maxId?: string
): Promise<AccountStatusesResponse> {
  const instanceUrl = await getInstanceUrl() || '';
  const raw = await get<any[]>(`/api/v1/accounts/${encodeURIComponent(accountId)}/statuses`, {
    max_id: maxId,
    limit: '20',
  });

  const posts = raw.map((p) => mapPost(p, instanceUrl));
  const nextMaxId = posts.length > 0 ? posts[posts.length - 1].id : null;

  return { posts, nextMaxId };
}

/** The posts an account has pinned to its profile. */
export async function getPinnedPosts(accountId: string): Promise<MastodonPost[]> {
  const instanceUrl = await getInstanceUrl() || '';
  const raw = await get<any[]>(`/api/v1/accounts/${encodeURIComponent(accountId)}/statuses`, {
    pinned: 'true',
  });
  return (raw || []).map(p => mapPost(p, instanceUrl));
}

/**
 * Follow an account.
 *
 * Returns the server's relationship rather than assuming success: following a
 * `locked` account creates a *request*, which comes back as `requested: true`
 * with `following` still false.
 */
export async function follow(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/follow`, {});
  return mapRelationship(raw);
}

/**
 * Unfollow an account. Also withdraws a pending follow request.
 */
export async function unfollow(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/unfollow`, {});
  return mapRelationship(raw);
}

export interface PostsPage {
  posts: MastodonPost[];
  /** Pass back to load the next page; null at the end. */
  next: PageCursor | null;
}

/**
 * Fetch a list of posts that pages on ids we never see.
 *
 * Saved and liked posts are kept in the order they were saved or liked, and page
 * on that record. The last post's own id is the wrong place to continue from.
 */
async function getKeptPosts(endpoint: string, cursor?: PageCursor | null): Promise<PostsPage> {
  const instanceUrl = await getInstanceUrl() || '';
  const { items, next } = await getPaginated<any[]>(endpoint, { limit: '20', ...(cursor ?? {}) });
  return { posts: (items || []).map(p => mapPost(p, instanceUrl)), next };
}

/**
 * Get bookmarked posts
 */
export async function getBookmarks(cursor?: PageCursor | null): Promise<PostsPage> {
  return getKeptPosts('/api/v1/bookmarks', cursor);
}

export interface UpdateCredentialsData {
  displayName?: string;
  note?: string;
  avatar?: UploadFile;
  header?: UploadFile;
  locked?: boolean;
  discoverable?: boolean;
  bot?: boolean;
}

/**
 * Update the current user's profile/credentials
 * Supports updating display name, bio, avatar, header, and boolean flags
 */
export async function updateCredentials(data: UpdateCredentialsData): Promise<MastodonAccount> {
  const instanceUrl = await getInstanceUrl() || '';

  // Convert camelCase to snake_case for the API
  const body: Record<string, string | boolean> = {};

  if (data.displayName !== undefined) {
    body.display_name = data.displayName;
  }
  if (data.note !== undefined) {
    body.note = data.note;
  }
  if (data.locked !== undefined) {
    body.locked = data.locked;
  }
  if (data.discoverable !== undefined) {
    body.discoverable = data.discoverable;
  }
  if (data.bot !== undefined) {
    body.bot = data.bot;
  }

  const endpoint = '/api/v1/accounts/update_credentials';
  const { avatar, header } = data;
  const raw =
    avatar || header
      ? await sendForm<any>(
          'PATCH',
          endpoint,
          Object.fromEntries(Object.entries(body).map(([name, value]) => [name, String(value)])),
          { avatar, header }
        )
      : await patch<any>(endpoint, body);
  const account = mapAccount(raw, instanceUrl);

  // Update the cached account data
  await setAccountCache(account);

  return account;
}

/**
 * Block an account
 */
export async function blockAccount(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/block`, {});
  return mapRelationship(raw);
}

/**
 * Unblock an account
 */
export async function unblockAccount(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/unblock`, {});
  return mapRelationship(raw);
}

/**
 * Mute an account
 */
export async function muteAccount(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/mute`, {});
  return mapRelationship(raw);
}

/**
 * Unmute an account
 */
export async function unmuteAccount(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/unmute`, {});
  return mapRelationship(raw);
}

/**
 * Get an account's followers
 */
export async function getFollowers(
  accountId: string,
  cursor?: PageCursor | null
): Promise<CursorAccountsResponse> {
  return getAccountCollection(`/api/v1/accounts/${encodeURIComponent(accountId)}/followers`, cursor);
}

/**
 * Get accounts that the specified account follows
 */
export async function getFollowing(
  accountId: string,
  cursor?: PageCursor | null
): Promise<CursorAccountsResponse> {
  return getAccountCollection(`/api/v1/accounts/${encodeURIComponent(accountId)}/following`, cursor);
}

/**
 * Get relationships with one or more accounts
 */
export async function getRelationships(accountIds: string[]): Promise<MastodonRelationship[]> {
  const raw = await get<any[]>('/api/v1/accounts/relationships', { id: accountIds });
  return raw.map(mapRelationship);
}

export interface CursorAccountsResponse {
  accounts: MastodonAccount[];
  /** Pass back to load the next page; null once the list is exhausted. */
  next: PageCursor | null;
}

/**
 * Fetch a collection of accounts that paginates on ids we never see.
 *
 * Follows, blocks, mutes and follow requests are keyed server-side on their own
 * record, not on the account — so the last account's `id` is the wrong
 * cursor and the `Link` header is the only correct way through the list.
 */
async function getAccountCollection(
  endpoint: string,
  cursor?: PageCursor | null
): Promise<CursorAccountsResponse> {
  const instanceUrl = await getInstanceUrl() || '';
  const { items, next } = await getPaginated<any[]>(endpoint, {
    limit: '40',
    ...(cursor ?? {}),
  });

  return {
    accounts: (items || []).map(a => mapAccount(a, instanceUrl)),
    next,
  };
}

/**
 * Accounts you have blocked.
 */
export async function getBlockedAccounts(cursor?: PageCursor | null): Promise<CursorAccountsResponse> {
  return getAccountCollection('/api/v1/blocks', cursor);
}

/**
 * Accounts you have muted.
 */
export async function getMutedAccounts(cursor?: PageCursor | null): Promise<CursorAccountsResponse> {
  return getAccountCollection('/api/v1/mutes', cursor);
}

/**
 * People waiting for you to approve their follow.
 *
 * Only ever non-empty for accounts with `locked` set, since an unlocked
 * account approves followers automatically.
 */
export async function getFollowRequests(cursor?: PageCursor | null): Promise<CursorAccountsResponse> {
  return getAccountCollection('/api/v1/follow_requests', cursor);
}

/**
 * Approve a follow request. Keyed on the requesting account's id.
 */
export async function authorizeFollowRequest(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(
    `/api/v1/follow_requests/${encodeURIComponent(accountId)}/authorize`,
    {}
  );
  return mapRelationship(raw);
}

/**
 * Decline a follow request. The requester is not notified.
 */
export async function rejectFollowRequest(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(
    `/api/v1/follow_requests/${encodeURIComponent(accountId)}/reject`,
    {}
  );
  return mapRelationship(raw);
}

/**
 * Get favourited posts
 */
export async function getFavourites(cursor?: PageCursor | null): Promise<PostsPage> {
  return getKeptPosts('/api/v1/favourites', cursor);
}

export interface FollowOptions {
  /** Show this account's boosts in your home timeline. Defaults to true. */
  reblogs?: boolean;
  /** Get a notification every time they post. */
  notify?: boolean;
  /** Only receive posts in these languages. */
  languages?: string[];
}

/**
 * Follow an account with options.
 *
 * `follow` alone sends no body, so it always uses the server defaults. This is
 * what turns on "notify me when they post" or silences a prolific booster
 * without unfollowing them.
 */
export async function followWithOptions(
  accountId: string,
  options: FollowOptions
): Promise<MastodonRelationship> {
  const body: Record<string, unknown> = {};
  if (options.reblogs !== undefined) body.reblogs = options.reblogs;
  if (options.notify !== undefined) body.notify = options.notify;
  if (options.languages?.length) body.languages = options.languages;

  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/follow`, body);
  return mapRelationship(raw);
}

/**
 * Set a private note on an account, visible only to you.
 *
 * Passing an empty string clears it.
 */
export async function setAccountNote(
  accountId: string,
  comment: string
): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/note`, {
    comment,
  });
  return mapRelationship(raw);
}

/**
 * Feature an account on your profile.
 */
export async function endorseAccount(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/pin`, {});
  return mapRelationship(raw);
}

export async function unendorseAccount(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(`/api/v1/accounts/${encodeURIComponent(accountId)}/unpin`, {});
  return mapRelationship(raw);
}

/**
 * Accounts you have featured on your profile.
 */
export async function getEndorsements(
  cursor?: PageCursor | null
): Promise<CursorAccountsResponse> {
  return getAccountCollection('/api/v1/endorsements', cursor);
}

/**
 * Remove somebody from your followers without blocking them.
 *
 * A quieter alternative to a block: they are not told, and can follow again.
 */
export async function removeFromFollowers(accountId: string): Promise<MastodonRelationship> {
  const raw = await post<any>(
    `/api/v1/accounts/${encodeURIComponent(accountId)}/remove_from_followers`,
    {}
  );
  return mapRelationship(raw);
}
