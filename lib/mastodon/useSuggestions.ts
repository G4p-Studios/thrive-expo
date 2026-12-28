import { useEffect, useState } from 'react';
import { getCustomEmoji } from './endpoints/emoji';
import { search } from './endpoints/search';

export interface Suggestion {
  key: string;
  /** What to show and read out. */
  label: string;
  /** What replaces the part being typed. */
  insert: string;
}

const MAX_SUGGESTIONS = 5;
const DELAY_MS = 300;

/**
 * The @mention, #hashtag or :emoji: being typed just before the cursor. It needs
 * two characters, since one matches nearly everything.
 */
const TOKEN = /(?:^|[\s(])([@#:])([\p{L}\p{N}_.@-]{2,})$/u;

export interface Token {
  kind: '@' | '#' | ':';
  query: string;
  start: number;
  end: number;
}

export function tokenAt(text: string, cursor: number): Token | null {
  const match = TOKEN.exec(text.slice(0, cursor));
  if (!match) return null;
  const [, kind, query] = match;
  return { kind: kind as Token['kind'], query, start: cursor - query.length - 1, end: cursor };
}

async function find({ kind, query }: Token): Promise<Suggestion[]> {
  if (kind === '@') {
    // Only accounts the server knows: looking up unknown ones is slow, and
    // would run again with every letter of a handle.
    const { accounts } = await search(query, {
      type: 'accounts',
      resolve: false,
      limit: MAX_SUGGESTIONS,
    });
    return accounts.map(account => ({
      key: account.id,
      label: `${account.displayName}, @${account.acct}`,
      insert: `@${account.acct} `,
    }));
  }

  if (kind === '#') {
    const { hashtags } = await search(query, { type: 'hashtags', limit: MAX_SUGGESTIONS });
    return hashtags.map(tag => ({ key: tag.name, label: `#${tag.name}`, insert: `#${tag.name} ` }));
  }

  const wanted = query.toLowerCase();
  const matches = (await getCustomEmoji()).filter(e => e.shortcode.toLowerCase().includes(wanted));
  return matches.slice(0, MAX_SUGGESTIONS).map(emoji => ({
    key: emoji.shortcode,
    label: `${emoji.shortcode} emoji`,
    insert: `:${emoji.shortcode}: `,
  }));
}

/** Ways to finish what is being typed. Empty when there is nothing to finish. */
export function useSuggestions(token: Token | null): Suggestion[] {
  const [found, setFound] = useState<{ for: string; suggestions: Suggestion[] } | null>(null);
  const wanted = token ? token.kind + token.query : null;

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      find({ kind: wanted[0] as Token['kind'], query: wanted.slice(1), start: 0, end: 0 })
        .then(suggestions => {
          if (!cancelled) setFound({ for: wanted, suggestions });
        })
        .catch(() => {
          // Suggestions are a convenience; typing it out still works.
        });
    }, DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wanted]);

  // Older results stay out of sight, or they would replace the wrong text.
  return found && found.for === wanted ? found.suggestions : [];
}
