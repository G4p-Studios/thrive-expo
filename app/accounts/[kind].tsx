import React, { useCallback } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import FollowAccountList from '@/components/FollowAccountList';
import {
  getFavouritedBy,
  getFollowers,
  getFollowing,
  getRebloggedBy,
  type PageCursor,
} from '@/lib/mastodon';

/** `id` is an account's for the first two, and a post's for the others. */
const KINDS = {
  followers: {
    title: 'Followers',
    load: getFollowers,
    emptyTitle: 'No followers to show',
    emptyBody: 'Some people choose to hide who follows them.',
  },
  following: {
    title: 'Following',
    load: getFollowing,
    emptyTitle: 'Nobody to show',
    emptyBody: 'Some people choose to hide who they follow.',
  },
  'liked-by': {
    title: 'Liked by',
    load: getFavouritedBy,
    emptyTitle: 'No likes to show',
    emptyBody: 'Your server may not know about every like.',
  },
  'boosted-by': {
    title: 'Boosted by',
    load: getRebloggedBy,
    emptyTitle: 'No boosts to show',
    emptyBody: 'Your server may not know about every boost.',
  },
} as const;

export default function AccountsScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: keyof typeof KINDS; id: string }>();
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const { title, load, emptyTitle, emptyBody } = KINDS[kind] ?? KINDS.followers;
  const loadPage = useCallback((cursor: PageCursor | null) => load(id, cursor), [load, id]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title, headerShown: true, headerBackTitle: 'Back' }} />
      <FollowAccountList load={loadPage} emptyTitle={emptyTitle} emptyBody={emptyBody} />
    </View>
  );
}

const styles = StyleSheet.create({ container: { flex: 1 } });
