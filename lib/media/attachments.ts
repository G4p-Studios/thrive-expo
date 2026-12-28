import type { MastodonMediaAttachment } from '@/types/mastodon';
import type { PlayableMedia } from './player';

/** What to call an attachment that nobody described. */
export function mediaKind(type: string): string {
  switch (type) {
    case 'audio':
      return 'Audio';
    case 'video':
      return 'Video';
    case 'gifv':
      return 'Animation';
    default:
      return 'Image';
  }
}

/**
 * What a screen reader says for each attachment. Anything that can be played says
 * what it is as well as its description, since that is the only sign there is a
 * Play action.
 */
export function describeAttachments(attachments: MastodonMediaAttachment[]): string[] {
  const seen: Record<string, number> = {};

  return attachments.map(attachment => {
    const kind = mediaKind(attachment.type);
    const total = attachments.filter(a => mediaKind(a.type) === kind).length;
    seen[kind] = (seen[kind] ?? 0) + 1;

    const name = total > 1 ? `${kind} ${seen[kind]}` : kind;
    const description = attachment.description?.trim();
    if (!description) return name;
    return kind === 'Image' ? description : `${name}: ${description}`;
  });
}

export interface PlayAction {
  /** What the action is called, without "Play" or "Pause". */
  name: string;
  media: PlayableMedia;
}

/**
 * The attachments that can be played, in order, with names that tell them apart:
 * "video" when there is one, "video 1" and "video 2" when there are more.
 *
 * Animations have no sound, so they are only worth playing full screen.
 */
export function playActions(
  attachments: MastodonMediaAttachment[] | undefined,
  author: string,
  fullScreen: boolean
): PlayAction[] {
  const playable = (attachments ?? []).slice(0, 4).filter(
    a => a.type === 'audio' || a.type === 'video' || (fullScreen && a.type === 'gifv')
  );
  const seen: Record<string, number> = {};

  return playable.map(attachment => {
    const type = attachment.type as PlayableMedia['type'];
    const kind = mediaKind(type).toLowerCase();
    const total = playable.filter(a => a.type === type).length;
    seen[type] = (seen[type] ?? 0) + 1;

    return {
      name: total > 1 ? `${kind} ${seen[type]}` : kind,
      media: {
        id: attachment.id,
        url: attachment.url,
        type,
        author,
        title: attachment.description?.trim() || mediaKind(type),
        artwork: type === 'audio' ? undefined : attachment.previewUrl,
      },
    };
  });
}
