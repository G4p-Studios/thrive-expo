import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { IconSymbol } from '@/components/IconSymbol';
import { colors } from '@/styles/commonStyles';
import { mediaKind } from '@/lib/media/attachments';
import { usePreferences } from '@/lib/preferences';
import type { MastodonMediaAttachment } from '@/types/mastodon';

interface MediaPlayerProps {
  attachment: MastodonMediaAttachment;
  /** Whether this is what the mini player is playing now. */
  playing: boolean;
  onPress: () => void;
}

/**
 * Audio, video or an animation in a post.
 *
 * Audio and video are a picture to tap: they play in the app's one player, which
 * the post's Play action also uses. The post speaks for these to screen readers.
 */
export default function MediaPlayer({ attachment, playing, onPress }: MediaPlayerProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  // Silent and looping, so it belongs in the post rather than the mini player.
  if (attachment.type === 'gifv') return <Animation url={attachment.url} />;

  const isAudio = attachment.type === 'audio';

  return (
    <TouchableOpacity
      style={[
        isAudio ? styles.audio : styles.video,
        { backgroundColor: theme.background, borderColor: theme.border },
      ]}
      onPress={onPress}
      accessible={false}
    >
      {!isAudio && attachment.previewUrl ? (
        <Image
          source={{ uri: attachment.previewUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessible={false}
        />
      ) : null}
      <View style={[styles.playButton, { backgroundColor: theme.primary }]}>
        <IconSymbol
          ios_icon_name={playing ? 'pause.fill' : 'play.fill'}
          android_material_icon_name={playing ? 'pause' : 'play-arrow'}
          size={24}
          color="#FFFFFF"
          accessible={false}
        />
      </View>
      {isAudio ? (
        <Text style={[styles.audioTitle, { color: theme.text }]} numberOfLines={2} accessible={false}>
          {attachment.description || mediaKind(attachment.type)}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

function Animation({ url }: { url: string }) {
  const player = useVideoPlayer(url, created => {
    created.loop = true;
    created.muted = true;
  });
  const { playAnimations } = usePreferences();

  useEffect(() => {
    if (playAnimations) player.play();
  }, [player, playAnimations]);

  return <VideoView player={player} style={styles.animation} contentFit="contain" nativeControls />;
}

const styles = StyleSheet.create({
  animation: { width: '100%', height: 200, borderRadius: 8 },
  video: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audio: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  audioTitle: { flex: 1, fontSize: 15 },
  playButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
