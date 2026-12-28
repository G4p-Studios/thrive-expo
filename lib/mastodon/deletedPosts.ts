import { useSyncExternalStore } from 'react';

/**
 * Posts deleted from this app since it started.
 *
 * A deleted post can still be sitting in several loaded lists at once: Home,
 * your profile, a custom feed. Rather than tell each of them, the post card
 * asks here, and shows nothing for a post that is gone.
 */
const deleted = new Set<string>();
const listeners = new Set<() => void>();

export function markPostDeleted(postId: string): void {
  deleted.add(postId);
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useIsPostDeleted(postId: string): boolean {
  return useSyncExternalStore(subscribe, () => deleted.has(postId), () => false);
}
