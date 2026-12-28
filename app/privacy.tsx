import React from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { Stack } from 'expo-router';
import FormList from '@/components/FormList';
import { colors } from '@/styles/commonStyles';

/**
 * Keep this true. If something new is collected or sent anywhere, it belongs
 * here, and in the app's privacy answers in App Store Connect.
 */
const SECTIONS: { title: string; paragraphs: string[] }[] = [
  {
    title: 'In short',
    paragraphs: [
      'Thrive only collects what it needs to connect you to the services you use, and performance and crash reports that help find and fix problems people are having.',
      'There are no ads, and Thrive does not track you across other apps or websites.',
    ],
  },
  {
    title: 'Your Mastodon account',
    paragraphs: [
      'Thrive connects straight to your Mastodon server. What you read, write and upload goes between your phone and that server, which has its own privacy policy. Pictures, audio and video in posts may come from other servers.',
      'You sign in on your server’s own page, so Thrive never sees your password. Your sign-in details, settings and drafts are kept on your phone.',
    ],
  },
  {
    title: 'Notifications',
    paragraphs: [
      'If you turn notifications on, your server sends them to your phone through Thrive’s relay, Expo and Apple. They are encrypted on the way, so none of those can read what is in them.',
      'The relay does not keep notifications. The address it uses to reach your phone can appear in its logs for a short time.',
    ],
  },
  {
    title: 'Performance and crash reports',
    paragraphs: [
      'Thrive sends reports to Expo about how quickly it starts, and about errors and crashes. They include your phone’s model, iOS version, language and country, the version of Thrive, and a random ID for your copy of the app.',
      'Thrive does not add your name, handle, posts, messages or server to them.',
    ],
  },
  {
    title: 'App updates',
    paragraphs: [
      'Thrive checks with Expo for updates. As with anything on the internet, the services Thrive connects to can see your internet address.',
    ],
  },
  {
    title: 'Camera, microphone and photos',
    paragraphs: [
      'These are only used when you choose to take, record or attach something. Only what you attach is sent, and it goes to your Mastodon server.',
    ],
  },
  {
    title: 'Your choices',
    paragraphs: [
      'You can turn notifications off in Settings. Signing out removes your sign-in details from your phone and stops notifications. To delete your posts or your account, use your Mastodon server.',
    ],
  },
];

export default function PrivacyScreen() {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{ title: 'Privacy Policy', headerShown: true, headerBackTitle: 'Back' }}
      />
      <FormList
        sections={SECTIONS.map(({ title, paragraphs }, index) => ({
          key: title,
          title,
          footer: index === SECTIONS.length - 1 ? 'Last updated 28 December 2026.' : undefined,
          rows: paragraphs.map((label, line) => ({ type: 'note' as const, key: String(line), label })),
        }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
