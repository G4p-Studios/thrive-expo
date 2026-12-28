import { useSyncExternalStore } from 'react';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';

/**
 * The app's one media player.
 *
 * Audio and video both go through it, so there is only ever one thing playing,
 * and it carries on while people move between screens. The mini player and the
 * full-screen player are two views of the same playback.
 */

export interface PlayableMedia {
  /** The attachment's id. */
  id: string;
  url: string;
  type: 'video' | 'audio' | 'gifv';
  /** Who posted it. */
  author: string;
  /** What it is: its description, or just "Video" or "Audio". */
  title: string;
  artwork?: string;
}

export type PlaybackStatus = 'loading' | 'playing' | 'paused' | 'ended';

export interface PlaybackState {
  media: PlayableMedia | null;
  status: PlaybackStatus;
  /** Set until the full-screen player has been opened. */
  wantsFullScreen: boolean;
  /** Why the last thing would not play, until it is dismissed. */
  error: string;
}

let state: PlaybackState = { media: null, status: 'paused', wantsFullScreen: false, error: '' };
const listeners = new Set<() => void>();

function update(change: Partial<PlaybackState>): void {
  state = { ...state, ...change };
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getState = () => state;

let player: VideoPlayer | null = null;
let playCount = 0;

/** Made the first time something plays, so that opening the app doesn't touch audio. */
export function getPlayer(): VideoPlayer {
  if (player) return player;

  const created = createVideoPlayer(null);
  created.addListener('playingChange', ({ isPlaying }) => {
    if (!state.media) return;
    if (isPlaying) {
      playCount += 1;
      update({ status: 'playing' });
    }
    // Reaching the end also stops it, and "ended" says more than "paused".
    else if (state.status === 'playing') update({ status: 'paused' });
  });
  created.addListener('playToEnd', () => {
    if (state.media && !created.loop) update({ status: 'ended' });
  });
  created.addListener('statusChange', ({ status }) => {
    if (status !== 'error' || !state.media) return;
    failToPlay(state.media);
  });
  player = created;
  return created;
}

function failToPlay(media: PlayableMedia): void {
  const kind = media.type === 'audio' ? 'audio' : 'video';
  closePlayer(() =>
    update({ error: `This ${kind} could not be played. Check your connection and try again.` })
  );
}

/** Play something from the start, or carry on if it is already loaded. */
export function playMedia(media: PlayableMedia): void {
  if (state.media?.id === media.id) {
    resume();
    return;
  }

  const target = getPlayer();
  target.pause();
  update({ media, status: 'loading', error: '' });
  target.loop = media.type === 'gifv';
  target.keepScreenOnWhilePlaying = media.type !== 'audio';
  // Puts it on the lock screen and in Control Centre.
  target.showNowPlayingNotification = true;
  target
    .replaceAsync({
      uri: media.url,
      metadata: { title: media.title, artist: media.author, artwork: media.artwork },
    })
    .then(() => {
      // Something else may have been chosen, or this closed, while it loaded.
      if (state.media?.id === media.id) target.play();
    })
    .catch(error => {
      if (state.media?.id !== media.id) return;
      console.warn('[Player] Could not load media:', error);
      failToPlay(media);
    });
}

function resume(): void {
  if (state.status === 'ended') getPlayer().replay();
  getPlayer().play();
}

export function pausePlayer(): void {
  if (state.media) player?.pause();
}

export function togglePlayback(): void {
  if (!state.media) return;
  if (state.status === 'playing') pausePlayer();
  else resume();
}

/** Play or pause this, whichever it isn't doing. */
export function toggleMedia(media: PlayableMedia): void {
  if (state.media?.id === media.id) togglePlayback();
  else playMedia(media);
}

export function openFullScreen(): void {
  if (state.media) update({ wantsFullScreen: true });
}

/** Called by MediaHost once it has acted on wantsFullScreen. */
export function fullScreenOpened(): void {
  update({ wantsFullScreen: false });
}

let inFullScreen = false;
let exitFullScreen: (() => void) | null = null;
let afterFullScreen: (() => void) | null = null;

/** Lets the player close full screen. MediaHost has the view that does it. */
export function setFullScreenExit(exit: (() => void) | null): void {
  exitFullScreen = exit;
}

export function setInFullScreen(value: boolean): void {
  inFullScreen = value;
  if (value) return;
  const next = afterFullScreen;
  afterFullScreen = null;
  next?.();
}

/** Stop, and put the mini player away. */
export function closePlayer(whenClosed?: () => void): void {
  player?.pause();
  // Taking the view away while it is full screen would leave a black screen
  // with nothing to close it.
  if (inFullScreen && exitFullScreen) {
    afterFullScreen = () => finishClosing(whenClosed);
    exitFullScreen();
  } else {
    finishClosing(whenClosed);
  }
}

function finishClosing(whenClosed?: () => void): void {
  update({ media: null, status: 'paused', wantsFullScreen: false });
  if (player) {
    player.showNowPlayingNotification = false;
    player.replaceAsync(null).catch(() => {});
  }
  whenClosed?.();
}

export function dismissPlaybackError(): void {
  update({ error: '' });
}

/** Goes up each time something starts, so others can tell the audio session was taken over. */
export function getPlayCount(): number {
  return playCount;
}

export function isMediaPlaying(): boolean {
  return state.media !== null && (state.status === 'playing' || state.status === 'loading');
}

export function usePlayback(): PlaybackState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Whether anything is loaded, for layouts that only need to know that. */
export function useHasMedia(): boolean {
  const read = () => state.media !== null;
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * The id of whichever of these is playing now. Posts use this rather than
 * usePlayback, so that a whole timeline doesn't redraw on every play and pause.
 */
export function usePlayingId(ids: string[]): string | null {
  const read = () => (state.media && isMediaPlaying() && ids.includes(state.media.id) ? state.media.id : null);
  return useSyncExternalStore(subscribe, read, read);
}
