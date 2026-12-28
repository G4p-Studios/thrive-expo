import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import CollectionForm from '@/components/CollectionForm';
import CollectionRow from '@/components/CollectionRow';
import ConfirmModal from '@/components/ConfirmModal';
import { IconSymbol } from '@/components/IconSymbol';
import {
  createCollection,
  getAccountCache,
  getCollections,
  getCollectionsFeaturing,
  verifyCredentials,
  type CollectionInput,
} from '@/lib/mastodon';
import type { MastodonCollection } from '@/types/mastodon';

/** The collections you have made, and the ones other people have put you in. */
export default function CollectionsScreen() {
  const router = useRouter();
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [mine, setMine] = useState<MastodonCollection[]>([]);
  const [featuring, setFeaturing] = useState<MastodonCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [supported, setSupported] = useState(true);
  const [creating, setCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const { id } = (await getAccountCache()) ?? (await verifyCredentials());
      const [made, addedTo] = await Promise.all([getCollections(id), getCollectionsFeaturing(id)]);
      setMine(made);
      setFeaturing(addedTo);
      setSupported(true);
    } catch (error: any) {
      if (error?.status === 404) setSupported(false);
      else setErrorMessage(error.message || 'Could not load your collections');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // On every visit, because a collection may have been changed or deleted.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleCreate = async (input: CollectionInput) => {
    const collection = await createCollection(input);
    setCreating(false);
    router.push(`/collection/${collection.id}` as any);
  };

  const sections = [
    {
      title: 'Made by you',
      data: mine,
      empty: 'None yet. Make one to recommend accounts you think are worth following.',
    },
    {
      title: 'You’re in',
      data: featuring,
      empty: 'Nobody has added you to a collection.',
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'Collections',
          headerShown: true,
          headerBackTitle: 'Back',
          headerRight: () =>
            loading || !supported ? null : (
              <TouchableOpacity
                onPress={() => setCreating(true)}
                style={styles.headerButton}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="New collection"
              >
                <IconSymbol
                  ios_icon_name="plus"
                  android_material_icon_name="add"
                  size={24}
                  color={theme.primary}
                />
              </TouchableOpacity>
            ),
        }}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : !supported ? (
        <View style={styles.center}>
          <Text style={[styles.message, { color: theme.text }]}>
            Your server doesn’t have collections yet. They need Mastodon 4.6 or later.
          </Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          renderItem={({ item }) => <CollectionRow collection={item} />}
          renderSectionHeader={({ section }) => (
            <Text
              style={[styles.sectionTitle, { color: theme.text, backgroundColor: theme.background }]}
              accessibilityRole="header"
            >
              {section.title}
            </Text>
          )}
          renderSectionFooter={({ section }) =>
            section.data.length === 0 ? (
              <Text style={[styles.empty, { color: theme.textSecondary }]}>{section.empty}</Text>
            ) : null
          }
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={theme.text}
            />
          }
        />
      )}

      {creating && <CollectionForm onSubmit={handleCreate} onClose={() => setCreating(false)} />}

      <ConfirmModal
        visible={!!errorMessage}
        title="Something went wrong"
        message={errorMessage}
        confirmLabel="OK"
        onConfirm={() => setErrorMessage('')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  headerButton: { padding: 8 },
  sectionTitle: { fontSize: 18, fontWeight: '700', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 6 },
  empty: { fontSize: 14, lineHeight: 20, paddingHorizontal: 16, paddingVertical: 8 },
});
