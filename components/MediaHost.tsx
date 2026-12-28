import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { VideoView } from 'expo-video';
import ConfirmModal from '@/components/ConfirmModal';
import {
  dismissPlaybackError,
  fullScreenOpened,
  getPlayer,
  setFullScreenExit,
  setInFullScreen,
  useHasMedia,
  usePlayback,
} from '@/lib/media/player';

/**
 * The view that the system's full-screen player opens from.
 *
 * It lives beside the navigator rather than in a post, so leaving the post, or
 * closing the full-screen player, doesn't stop what is playing. It is never seen
 * itself: it sits behind everything, one point across.
 */
export default function MediaHost() {
  const hasMedia = useHasMedia();
  const { error } = usePlayback();

  return (
    <>
      {hasMedia && <FullScreenSource />}
      <ConfirmModal
        visible={!!error}
        title="Can’t play this"
        message={error}
        confirmLabel="OK"
        onConfirm={dismissPlaybackError}
      />
    </>
  );
}

function FullScreenSource() {
  const { wantsFullScreen } = usePlayback();
  const view = useRef<VideoView>(null);
  // Full screen can only open from a view that is already on screen.
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    setFullScreenExit(() => {
      view.current?.exitFullscreen().catch(() => setInFullScreen(false));
    });
    return () => {
      setFullScreenExit(null);
      setInFullScreen(false);
    };
  }, []);

  useEffect(() => {
    if (!onScreen || !wantsFullScreen) return;
    fullScreenOpened();
    view.current?.enterFullscreen().catch(problem => {
      console.warn('[Player] Could not open full screen:', problem);
    });
  }, [onScreen, wantsFullScreen]);

  return (
    <View
      style={styles.source}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      onLayout={() => setOnScreen(true)}
    >
      {/* Its controls are what full screen shows, so they stay on. */}
      <VideoView
        ref={view}
        player={getPlayer()}
        style={styles.fill}
        contentFit="contain"
        nativeControls
        fullscreenOptions={{ enable: true }}
        onFullscreenEnter={() => setInFullScreen(true)}
        onFullscreenExit={() => setInFullScreen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  source: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, overflow: 'hidden' },
  fill: { width: 1, height: 1 },
});
