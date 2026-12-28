
import React, { useState, useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useColorScheme,
  Image,
  ImageSourcePropType,
  ActivityIndicator,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import { closePlayer } from '@/lib/media/player';
import { IconSymbol } from '@/components/IconSymbol';
import { MastodonAccount } from '@/types/mastodon';
import { verifyCredentials, signOut, getAccountCache, getInstanceUrl } from '@/lib/mastodon';
import { stopNotificationDelivery } from '@/lib/notifications';

function resolveImageSource(source: string | number | ImageSourcePropType | undefined): ImageSourcePropType {
  if (!source) return { uri: '' };
  if (typeof source === 'string') return { uri: source };
  return source as ImageSourcePropType;
}

const MENU = [
  { path: '/bookmarks', label: 'Saved Posts', hint: 'Double tap to view your saved posts', ios: 'bookmark.fill', android: 'bookmark' },
  { path: '/liked', label: 'Liked Posts', hint: 'Double tap to view posts you have liked', ios: 'heart.fill', android: 'favorite' },
  { path: '/scheduled', label: 'Scheduled Posts', hint: 'Double tap to view posts waiting to go out', ios: 'clock.fill', android: 'schedule' },
  { path: '/lists', label: 'Custom Feeds', hint: 'Double tap to manage your custom feeds', ios: 'list.bullet', android: 'list' },
  { path: '/collections', label: 'Collections', hint: 'Double tap to see collections you have made or are in', ios: 'person.2.fill', android: 'people' },
  { path: '/settings', label: 'Settings', hint: 'Double tap to open settings', ios: 'gear', android: 'settings' },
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

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Tappable Profile Area */}
        <TouchableOpacity 
          style={[styles.profileCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={handleViewProfile}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`View full profile. ${displayNameText}, ${usernameText}, ${instanceText}`}
          accessibilityHint="Double tap to view your complete profile"
        >
          <Image
            source={resolveImageSource(account.avatar)}
            style={styles.avatar}
          />
          <View style={styles.profileInfo}>
            <Text style={[styles.displayName, { color: theme.text }]}>
              {displayNameText}
            </Text>
            <Text style={[styles.username, { color: theme.textSecondary }]}>
              {usernameText}
            </Text>
            <Text style={[styles.instance, { color: theme.textSecondary }]}>
              {instanceText}
            </Text>
          </View>
          <IconSymbol
            ios_icon_name="chevron.right"
            android_material_icon_name="arrow-forward"
            size={24}
            color={theme.textSecondary}
          />
        </TouchableOpacity>

        {/* Menu Options */}
        <View style={styles.menuSection}>
          {MENU.map(item => (
            <TouchableOpacity
              key={item.path}
              style={[styles.menuItem, { borderBottomColor: theme.border }]}
              onPress={() => router.push(item.path as any)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityHint={item.hint}
            >
              <IconSymbol
                ios_icon_name={item.ios}
                android_material_icon_name={item.android}
                size={24}
                color={theme.primary}
                style={{ marginRight: 16 }}
              />
              <Text style={[styles.menuItemText, { color: theme.text }]}>{item.label}</Text>
              <IconSymbol
                ios_icon_name="chevron.right"
                android_material_icon_name="arrow-forward"
                size={20}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Sign out */}
        <View style={styles.section}>
          <TouchableOpacity
            style={[styles.signOutButton, { borderColor: theme.border }]}
            onPress={handleSignOutConfirm}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            accessibilityHint="Double tap to sign out of your Mastodon account"
          >
            <IconSymbol
              ios_icon_name="link.badge.minus"
              android_material_icon_name="link-off"
              size={20}
              color={theme.error}
              style={{ marginRight: 8 }}
            />
            <Text style={[styles.signOutButtonText, { color: theme.error }]}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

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
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 24,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginRight: 16,
  },
  profileInfo: {
    flex: 1,
  },
  displayName: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  username: {
    fontSize: 14,
    marginBottom: 2,
  },
  instance: {
    fontSize: 12,
  },
  profileSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  menuSection: {
    marginBottom: 24,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  menuItemText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  section: {
    marginBottom: 24,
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
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  signOutButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
