
import { useFonts } from "expo-font";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { ObserveRoot } from "expo-observe";
import { useColorScheme } from "react-native";
// Theming comes from expo-router since SDK 56; @react-navigation/native is no
// longer compatible and breaks the production bundle.
import { Stack, DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import "react-native-reanimated";
import { useNotifications } from "@/lib/notifications/useNotifications";

SplashScreen.preventAutoHideAsync();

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
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="connect-mastodon" />
            <Stack.Screen name="mastodon-callback" />
            <Stack.Screen name="post/[id]" options={{ headerShown: true }} />
            <Stack.Screen name="+not-found" options={{ headerShown: true }} />
          </Stack>
        </ThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

export default ObserveRoot.wrap(RootLayout);
