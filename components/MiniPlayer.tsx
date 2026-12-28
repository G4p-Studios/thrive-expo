import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconSymbol } from '@/components/IconSymbol';
import { colors } from '@/styles/commonStyles';
import { closePlayer, openFullScreen, togglePlayback, usePlayback } from '@/lib/media/player';

interface MiniPlayerProps {
  /** Beside the tab bar rather than above it, where there is less room. */
  compact?: boolean;
}

/** What is playing, with a way to pause it, close it, or open it full screen. */
export default function MiniPlayer({ compact }: MiniPlayerProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const { media, status } = usePlayback();
  if (!media) return null;

  const playing = status === 'playing' || status === 'loading';

  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.info}
        onPress={openFullScreen}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`Mini player: ${media.title}, from ${media.author}`}
        accessibilityHint="Opens the full-screen player"
      >
        {media.artwork ? (
          <Image source={{ uri: media.artwork }} style={styles.artwork} accessible={false} />
        ) : (
          <IconSymbol
            ios_icon_name={media.type === 'audio' ? 'waveform' : 'play.rectangle'}
            android_material_icon_name={media.type === 'audio' ? 'graphic-eq' : 'movie'}
            size={24}
            color={theme.text}
            accessible={false}
          />
        )}
        <View style={styles.text}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1} accessible={false}>
            {media.title}
          </Text>
          {!compact && (
            <Text
              style={[styles.author, { color: theme.textSecondary }]}
              numberOfLines={1}
              accessible={false}
            >
              {media.author}
            </Text>
          )}
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.button}
        onPress={togglePlayback}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause' : 'Play'}
      >
        <IconSymbol
          ios_icon_name={playing ? 'pause.fill' : 'play.fill'}
          android_material_icon_name={playing ? 'pause' : 'play-arrow'}
          size={24}
          color={theme.text}
          accessible={false}
        />
      </TouchableOpacity>

      {!compact && (
        <TouchableOpacity
          style={styles.button}
          onPress={() => closePlayer()}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Close mini player"
        >
          <IconSymbol
            ios_icon_name="xmark"
            android_material_icon_name="close"
            size={20}
            color={theme.textSecondary}
            accessible={false}
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

/** The mini player along the bottom of a screen that has no tab bar to sit on. */
export function MiniPlayerBar() {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <MiniPlayer />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingLeft: 12,
    paddingRight: 4,
  },
  info: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  artwork: { width: 34, height: 34, borderRadius: 6 },
  text: { flex: 1 },
  title: { fontSize: 14, fontWeight: '600' },
  author: { fontSize: 12 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
