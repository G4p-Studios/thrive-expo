import { getStoredDrafts, setStoredDrafts } from './storage';
import type { PollInput, PostVisibility } from './endpoints/statuses';
import type { MastodonMediaAttachment, QuoteApprovalPolicy } from '@/types/mastodon';

/** An unfinished post, kept on this device. */
export interface Draft {
  content: string;
  /** Null when the content warning is off. */
  spoilerText: string | null;
  visibility: PostVisibility;
  poll: PollInput | null;
  language: string | null;
  quotePolicy: QuoteApprovalPolicy | null;
  media: MastodonMediaAttachment[];
  markSensitive: boolean;
  savedAt: number;
}

const MAX_DRAFTS = 10;

/** Servers delete uploads that no post has used, usually after a day. */
const MEDIA_LIFETIME_MS = 12 * 60 * 60 * 1000;

/**
 * What a draft belongs to. There is one for new posts, one for new messages, and
 * one for each post being answered or quoted, so that a half-written reply never
 * turns up under somebody else's post.
 */
export function draftKey(context: {
  replyToId?: string;
  quotingId?: string;
  isMessage?: boolean;
}): string {
  if (context.replyToId) return `reply:${context.replyToId}`;
  if (context.quotingId) return `quote:${context.quotingId}`;
  return context.isMessage ? 'message' : 'new';
}

async function readAll(): Promise<Record<string, Draft>> {
  try {
    return JSON.parse((await getStoredDrafts()) || '{}');
  } catch {
    return {};
  }
}

export async function getDraft(key: string): Promise<Draft | null> {
  const draft = (await readAll())[key];
  if (!draft) return null;
  const mediaExpired = Date.now() - draft.savedAt > MEDIA_LIFETIME_MS;
  return { ...draft, media: mediaExpired ? [] : draft.media };
}

export async function saveDraft(key: string, draft: Draft): Promise<void> {
  const newestFirst = Object.entries({ ...(await readAll()), [key]: draft }).sort(
    ([, a], [, b]) => b.savedAt - a.savedAt
  );
  await setStoredDrafts(JSON.stringify(Object.fromEntries(newestFirst.slice(0, MAX_DRAFTS))));
}

export async function deleteDraft(key: string): Promise<void> {
  const drafts = await readAll();
  if (!(key in drafts)) return;
  delete drafts[key];
  await setStoredDrafts(JSON.stringify(drafts));
}
