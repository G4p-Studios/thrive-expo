import React from 'react';
import { Platform, View } from 'react-native';
// Since SDK 56 expo-router owns navigation and re-exports these itself.
// Importing them from @react-navigation/native instead fails the production
// bundle, even though it typechecks.
import { Tabs, useTheme } from 'expo-router';
import { IconSymbol } from '@/components/IconSymbol';
import MiniPlayer from '@/components/MiniPlayer';
import { useHasMedia } from '@/lib/media/player';
import { HAS_TAB_ACCESSORY } from '@/utils/nativeTabAccessory';

// Conditionally import NativeTabs only on iOS (SDK 55 API)
let NativeTabs: typeof import('expo-router/unstable-native-tabs').NativeTabs;

if (Platform.OS === 'ios') {
  const nativeTabsModule = require('expo-router/unstable-native-tabs');
  NativeTabs = nativeTabsModule.NativeTabs;
}

/** The mini player on its place above the tab bar, or beside it once that shrinks. */
function TabMiniPlayer() {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  return <MiniPlayer compact={placement === 'inline'} />;
}

function IOSTabLayout() {
  const hasMedia = useHasMedia();

  return (
    <NativeTabs>
      {hasMedia && HAS_TAB_ACCESSORY && (
        <NativeTabs.BottomAccessory>
          <TabMiniPlayer />
        </NativeTabs.BottomAccessory>
      )}
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(explore)">
        <NativeTabs.Trigger.Label>Explore</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'magnifyingglass', selected: 'magnifyingglass' }} md="search" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(notifications)">
        <NativeTabs.Trigger.Label>Notifications</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bell', selected: 'bell.fill' }} md="notifications" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(messages)">
        <NativeTabs.Trigger.Label>Messages</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'envelope', selected: 'envelope.fill' }} md="mail" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(profile)">
        <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function AndroidTabLayout() {
  const theme = useTheme();

  const activeColor = theme.colors.primary;
  const inactiveColor = theme.dark ? '#ADADAD' : '#666666';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor: theme.colors.card,
          borderTopColor: theme.colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="(home)"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home, 1 of 5',
          tabBarIcon: ({ color, size }) => (
            <View accessible={false}>
              <IconSymbol
                ios_icon_name="house.fill"
                android_material_icon_name="home"
                size={size}
                color={color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(explore)"
        options={{
          title: 'Explore',
          tabBarAccessibilityLabel: 'Explore, 2 of 5',
          tabBarIcon: ({ color, size }) => (
            <View accessible={false}>
              <IconSymbol
                ios_icon_name="magnifyingglass"
                android_material_icon_name="search"
                size={size}
                color={color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(notifications)"
        options={{
          title: 'Notifications',
          tabBarAccessibilityLabel: 'Notifications, 3 of 5',
          tabBarIcon: ({ color, size }) => (
            <View accessible={false}>
              <IconSymbol
                ios_icon_name="bell.fill"
                android_material_icon_name="notifications"
                size={size}
                color={color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(messages)"
        options={{
          title: 'Messages',
          tabBarAccessibilityLabel: 'Messages, 4 of 5',
          tabBarIcon: ({ color, size }) => (
            <View accessible={false}>
              <IconSymbol
                ios_icon_name="envelope.fill"
                android_material_icon_name="mail"
                size={size}
                color={color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="(profile)"
        options={{
          title: 'Me',
          tabBarAccessibilityLabel: 'Me, 5 of 5',
          tabBarIcon: ({ color, size }) => (
            <View accessible={false}>
              <IconSymbol
                ios_icon_name="person.fill"
                android_material_icon_name="person"
                size={size}
                color={color}
              />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  if (Platform.OS === 'ios') {
    return <IOSTabLayout />;
  }
  return <AndroidTabLayout />;
}
