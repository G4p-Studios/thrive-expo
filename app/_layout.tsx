
import { useFonts } from "expo-font";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { ObserveRoot } from "expo-observe";
import { StyleSheet, useColorScheme, View } from "react-native";
// Theming comes from expo-router since SDK 56; @react-navigation/native is no
// longer compatible and breaks the production bundle.
import { Stack, DarkTheme, DefaultTheme, ThemeProvider, useSegments } from "expo-router";
import "react-native-reanimated";
import { useNotifications } from "@/lib/notifications/useNotifications";
import MediaHost from "@/components/MediaHost";
import { MiniPlayerBar } from "@/components/MiniPlayer";
import { togglePlayback, useHasMedia } from "@/lib/media/player";
import { HAS_TAB_ACCESSORY } from "@/utils/nativeTabAccessory";

SplashScreen.preventAutoHideAsync();

/** Holds the navigator, with whatever is playing underneath it. */
function PlayerFrame({ children }: { children: React.ReactNode }) {
  const hasMedia = useHasMedia();
  const segments = useSegments();
  const inTabBar = HAS_TAB_ACCESSORY && segments[0] === "(tabs)";

  return (
    <View
      style={styles.fill}
      // Without this, React Native only makes a real view of it once something
      // plays, and has to rebuild every screen inside it to do so.
      collapsable={false}
      // VoiceOver's two-finger double tap, which people use to pause anything.
      onMagicTap={hasMedia ? togglePlayback : undefined}
    >
      <MediaHost />
      <View style={styles.fill} collapsable={false}>
        {children}
      </View>
      {hasMedia && !inTabBar && <MiniPlayerBar />}
    </View>
  );
}

function RootLayout() {
  const [loaded] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });

  // Sets up notification handling, foreground polling and tap routing.
  useNotifications();

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  const colorScheme = useColorScheme();

  if (!loaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
          <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
          <PlayerFrame>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="connect-mastodon" />
              <Stack.Screen name="mastodon-callback" />
              <Stack.Screen name="post/[id]" options={{ headerShown: true }} />
              <Stack.Screen name="+not-found" options={{ headerShown: true }} />
            </Stack>
          </PlayerFrame>
        </ThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});

export default ObserveRoot.wrap(RootLayout);
