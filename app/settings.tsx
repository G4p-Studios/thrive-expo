import React, { useState } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import FormList from '@/components/FormList';
import type { FormRow } from '@/components/form';
import { setPreference, usePreferences } from '@/lib/preferences';

function version(): string {
  const build = Constants.platform?.ios?.buildNumber;
  const name = Constants.expoConfig?.version ?? '';
  return build ? `${name} (${build})` : name;
}

const PAGES = {
  privacy: {
    title: 'Privacy Policy',
    message:
      'This app does not collect or store any personal data beyond what is necessary to connect to your Mastodon instance.',
  },
  help: {
    title: 'Help & Support',
    message:
      'For help with using this app, please visit the Mastodon documentation or contact your instance administrator.',
  },
};

export default function SettingsScreen() {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const router = useRouter();
  const preferences = usePreferences();
  const [page, setPage] = useState<keyof typeof PAGES>('help');
  const [pageVisible, setPageVisible] = useState(false);

  const screen = (
    path: string,
    label: string,
    hint: string,
    ios: string,
    android: string
  ): FormRow => ({
    type: 'link',
    key: path,
    label,
    hint,
    ios,
    android,
    onPress: () => router.push(path as any),
  });

  const open = (next: keyof typeof PAGES) => {
    setPage(next);
    setPageVisible(true);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Settings', headerShown: true, headerBackTitle: 'Back' }} />

      <FormList
        sections={[
          {
            key: 'notifications',
            title: 'Notifications',
            rows: [
              screen(
                '/notification-settings',
                'Notifications',
                'Choose what you are told about, and when',
                'bell.fill',
                'notifications'
              ),
              screen(
                '/notification-filtering',
                'Notification filtering',
                'Hold notifications from strangers for review',
                'line.3.horizontal.decrease.circle.fill',
                'filter-list'
              ),
            ],
          },
          {
            key: 'media',
            title: 'Media',
            rows: [
              {
                type: 'switch',
                key: 'animations',
                label: 'Play animations',
                hint: 'Start silent, looping animations by themselves',
                ios: 'play.circle.fill',
                android: 'play-arrow',
                value: preferences.playAnimations,
                onChange: value => setPreference('playAnimations', value),
              },
              {
                type: 'switch',
                key: 'sensitive',
                label: 'Show sensitive media',
                hint: 'Show it without asking first. Content warnings still hide a post.',
                ios: 'eye.slash.fill',
                android: 'visibility-off',
                value: preferences.showSensitiveMedia,
                onChange: value => setPreference('showSensitiveMedia', value),
              },
            ],
          },
          {
            key: 'account',
            title: 'Account',
            rows: [
              screen(
                '/follow-requests',
                'Follow requests',
                'Approve or decline people waiting to follow you',
                'person.crop.circle.badge.questionmark',
                'person-add'
              ),
              screen(
                '/followed-tags',
                'Followed hashtags',
                'Hashtags mixed into your home timeline',
                'number',
                'tag'
              ),
              screen(
                '/announcements',
                'Server announcements',
                'News from the people running your server',
                'megaphone.fill',
                'campaign'
              ),
            ],
          },
          {
            key: 'hidden',
            title: 'What you don’t see',
            rows: [
              screen(
                '/filters',
                'Filters',
                'Hide posts containing words you choose',
                'line.3.horizontal.decrease.circle.fill',
                'filter-alt'
              ),
              screen(
                '/muted',
                'Muted accounts',
                'Accounts hidden from your timelines',
                'speaker.slash.fill',
                'volume-off'
              ),
              screen(
                '/blocked',
                'Blocked accounts',
                'Accounts that cannot follow you or see your posts',
                'hand.raised.fill',
                'block'
              ),
              screen(
                '/blocked-domains',
                'Blocked servers',
                'Whole servers hidden from you',
                'server.rack',
                'dns'
              ),
            ],
          },
          {
            key: 'about',
            title: 'About',
            footer: `Thrive, a Mastodon client. Version ${version()}.`,
            rows: [
              {
                type: 'button',
                key: 'privacy',
                label: PAGES.privacy.title,
                ios: 'lock.shield.fill',
                android: 'privacy-tip',
                onPress: () => open('privacy'),
              },
              {
                type: 'button',
                key: 'help',
                label: PAGES.help.title,
                ios: 'questionmark.circle.fill',
                android: 'help',
                onPress: () => open('help'),
              },
            ],
          },
        ]}
      />

      <ConfirmModal
        visible={pageVisible}
        title={PAGES[page].title}
        message={PAGES[page].message}
        confirmLabel="OK"
        onConfirm={() => setPageVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
