
import React, { useState, useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import FormList from '@/components/FormList';
import { closePlayer } from '@/lib/media/player';
import { IconSymbol } from '@/components/IconSymbol';
import { MastodonAccount } from '@/types/mastodon';
import { verifyCredentials, signOut, getAccountCache, getInstanceUrl } from '@/lib/mastodon';
import { stopNotificationDelivery } from '@/lib/notifications';

const MENU = [
  { path: '/bookmarks', label: 'Saved Posts', ios: 'bookmark.fill', android: 'bookmark' },
  { path: '/liked', label: 'Liked Posts', ios: 'heart.fill', android: 'favorite' },
  { path: '/scheduled', label: 'Scheduled Posts', ios: 'clock.fill', android: 'schedule' },
  { path: '/lists', label: 'Custom Feeds', ios: 'list.bullet', android: 'list' },
  { path: '/collections', label: 'Collections', ios: 'person.2.fill', android: 'people' },
  { path: '/settings', label: 'Settings', ios: 'gear', android: 'settings' },
] as const;

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const [account, setAccount] = useState<MastodonAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const isDark = colorScheme === 'dark';
  const theme = isDark ? colors.dark : colors.light;

  useEffect(() => {
    console.log('ProfileScreen (Me tab) mounted, loading Mastodon account');
    loadMastodonAccount();
  }, []);

  const loadMastodonAccount = async () => {
    try {
      console.log('Fetching Mastodon account info');
      // First try to get cached account data
      const cachedAccount = await getAccountCache();
      if (cachedAccount) {
        // Make sure we have instanceUrl on the account
        const instanceUrl = await getInstanceUrl();
        setAccount({ ...cachedAccount, instanceUrl: instanceUrl || cachedAccount.instanceUrl });
        setLoading(false);
      }

      // Then verify credentials and update
      const freshAccount = await verifyCredentials();
      const instanceUrl = await getInstanceUrl();
      setAccount({ ...freshAccount, instanceUrl: instanceUrl || '' });
    } catch (error: any) {
      console.error('Failed to load Mastodon account:', error);
      setAccount(null);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = () => {
    console.log('User tapped Connect Mastodon button');
    router.push('/connect-mastodon');
  };

  const handleViewProfile = () => {
    console.log('User tapped profile area to view full profile');
    if (account) router.push(`/account/${account.id}` as any);
  };

  const handleSignOutConfirm = () => {
    console.log('User tapped sign out');
    setSignOutModalVisible(true);
  };

  const handleSignOut = async () => {
    setSignOutModalVisible(false);
    closePlayer();
    setLoading(true);

    try {
      console.log('Signing out...');
      // Clear all local auth data
      // Needs the access token, so it has to come first.
      await stopNotificationDelivery();
      await signOut();
      console.log('Local auth data cleared');
    } catch (error: any) {
      console.error('Failed to clear auth data:', error);
    } finally {
      setAccount(null);
      setLoading(false);

      // Redirect to connect screen
      console.log('Redirecting to connect screen');
      router.replace('/connect-mastodon');
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen
          options={{
            title: 'Me',
            headerShown: true,
          }}
        />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      </View>
    );
  }

  if (!account) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen
          options={{
            title: 'Me',
            headerShown: true,
          }}
        />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.profileSection}>
            <IconSymbol
              ios_icon_name="person.circle.fill"
              android_material_icon_name="account-circle"
              size={100}
              color={theme.primary}
              style={{ marginBottom: 16 }}
            />
            <Text style={[styles.emptyText, { color: theme.text, marginBottom: 16 }]}>
              No Mastodon account connected
            </Text>
            <TouchableOpacity 
              style={[styles.connectButton, { backgroundColor: theme.primary }]} 
              onPress={handleConnect}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Connect Mastodon account"
              accessibilityHint="Double tap to connect your Mastodon account"
            >
              <Text style={styles.connectButtonText}>Connect Mastodon</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  const displayNameText = account.displayName || account.username;
  const usernameText = `@${account.username}`;
  const instanceText = account.instanceUrl ? new URL(account.instanceUrl).hostname : '';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'Me',
          headerShown: true,
        }}
      />

      <FormList
        sections={[
          {
            key: 'profile',
            rows: [
              {
                type: 'link',
                key: 'profile',
                label: displayNameText,
                hint: [usernameText, instanceText].filter(Boolean).join(' on '),
                avatar: account.avatar || undefined,
                ios: 'person.crop.circle.fill',
                android: 'account-circle',
                onPress: handleViewProfile,
              },
            ],
          },
          {
            key: 'menu',
            rows: MENU.map(item => ({
              type: 'link' as const,
              key: item.path,
              label: item.label,
              ios: item.ios,
              android: item.android,
              onPress: () => router.push(item.path as any),
            })),
          },
          {
            key: 'sign-out',
            rows: [
              {
                type: 'button',
                key: 'sign-out',
                label: 'Sign out',
                ios: 'rectangle.portrait.and.arrow.right',
                android: 'logout',
                destructive: true,
                onPress: handleSignOutConfirm,
              },
            ],
          },
        ]}
      />

      {/* Sign out confirmation */}
      <ConfirmModal
        visible={signOutModalVisible}
        title="Sign out?"
        message="You will need to sign in again to use Thrive. Your posts and account are not affected."
        confirmLabel="Sign out"
        destructive
        onConfirm={handleSignOut}
        onCancel={() => setSignOutModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  scrollContent: {
    padding: 16,
  },
  profileSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
  },
  connectButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  connectButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
