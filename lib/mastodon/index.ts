// Re-export everything for convenient imports

// Storage
export {
  getAccessToken,
  setAccessToken,
  getInstanceUrl,
  setInstanceUrl,
  getAccountCache,
  setAccountCache,
  getInstanceConfigCache,
  setInstanceConfigCache,
  clearAuth,
  clearOAuthApps,
  isAuthenticated,
} from './storage';

// OAuth
export {
  registerApp,
  exchangeCode,
  getRedirectUri,
  normalizeInstanceUrl,
  signOut,
} from './oauth';

// Client
export {
  MastodonAPIError,
  NotAuthenticatedError,
  authenticatedFetch,
  mastodonFetch,
  sendForm,
  type UploadFile,
  getPaginated,
  parseLinkHeader,
} from './client';
export type { PageCursor, PaginatedResult } from './client';

// Mentions
export {
  buildReplyMentions,
  formatMentionPrefix,
  getReplyTarget,
} from './mentions';

// Streaming
export { MastodonStream, type StreamName, type StreamHandlers } from './streaming';
export { useTimelineStream } from './useTimelineStream';

// Current account
export {
  primeCurrentAccount,
  getCurrentAccountSync,
  clearCurrentAccountCache,
  postMentionsCurrentUser,
} from './currentAccount';

// HTML
export { stripHtml } from './html';

// Quote posts
export { buildQuoteLabel, type QuoteLabel } from './quoteLabel';
export { useQuoteSupport } from './useQuoteSupport';
export { useIsPostDeleted } from './deletedPosts';

// Dates
export { formatDateTime } from './dates';

// Composer
export { LANGUAGES, languageName } from './languages';
export { draftKey, getDraft, saveDraft, deleteDraft, type Draft } from './drafts';
export { tokenAt, useSuggestions, type Suggestion } from './useSuggestions';

// Spoken labels
export { joinSpokenParts } from './speech';
export {
  describeNotificationGroup,
  describeAccounts,
  buildNotificationGroupLabel,
} from './notificationGroupLabel';

// Status length
export { countStatusCharacters, countableText } from './statusLength';

// Idempotency
export { generateIdempotencyKey } from './idempotency';

// Endpoints
export * from './endpoints/timelines';
export * from './endpoints/statuses';
export * from './endpoints/accounts';
export * from './endpoints/notifications';
export * from './endpoints/groupedNotifications';
export * from './endpoints/notificationPolicy';
export * from './endpoints/scheduledStatuses';
export * from './endpoints/featuredTags';
export * from './endpoints/lists';
export * from './endpoints/emoji';
export * from './endpoints/collections';
export * from './endpoints/search';
export * from './endpoints/media';
export * from './endpoints/instance';
export * from './endpoints/polls';
export * from './endpoints/reports';
export * from './endpoints/domainBlocks';
export * from './endpoints/filters';
export * from './endpoints/conversations';
export * from './endpoints/markers';
export * from './endpoints/discovery';
export * from './endpoints/preferences';
export * from './endpoints/push';
