
import React, { useState, useEffect, useCallback } from 'react';
import { Stack, useRouter } from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  useColorScheme,
  RefreshControl,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import PromptModal from '@/components/PromptModal';
import { IconSymbol } from '@/components/IconSymbol';
import { getLists, createList, deleteList } from '@/lib/mastodon';
import { MastodonList } from '@/types/mastodon';

export default function ListsScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const [lists, setLists] = useState<MastodonList[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  // Kept when a feed could not be made, so the name isn't lost.
  const [unsavedName, setUnsavedName] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [listToDelete, setListToDelete] = useState<string | null>(null);

  const isDark = colorScheme === 'dark';
  const theme = isDark ? colors.dark : colors.light;

  useEffect(() => {
    console.log('ListsScreen mounted, loading lists');
    loadLists();
  }, []);

  const loadLists = useCallback(async () => {
    try {
      console.log('Loading Mastodon lists');
      if (!refreshing) {
        setLoading(true);
      }
      const response = await getLists();
      console.log(`Loaded ${response.length} lists`);
      setLists(response);
    } catch (error: any) {
      console.error('Failed to load lists:', error);
      setErrorMessage(error.message || 'Failed to load lists');
      setErrorModalVisible(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshing]);

  const handleCreateList = async (name: string) => {
    setCreateModalVisible(false);
    const trimmedTitle = name.trim();
    if (!trimmedTitle) {
      setErrorMessage('A custom feed needs a name.');
      setErrorModalVisible(true);
      return;
    }

    try {
      console.log('Creating new list:', trimmedTitle);
      const newList = await createList(trimmedTitle);
      console.log('List created successfully:', newList.id);
      setLists((prev) => [newList, ...prev]);
      setUnsavedName('');
    } catch (error: any) {
      console.error('Failed to create list:', error);
      setUnsavedName(trimmedTitle);
      setErrorMessage(error.message || 'Failed to create list');
      setErrorModalVisible(true);
    }
  };

  const handleDeleteConfirm = (listId: string) => {
    console.log('User requested to delete list:', listId);
    setListToDelete(listId);
    setDeleteConfirmVisible(true);
  };

  const handleDeleteList = async () => {
    if (!listToDelete) return;

    setDeleteConfirmVisible(false);

    try {
      console.log('Deleting list:', listToDelete);
      await deleteList(listToDelete);
      console.log('List deleted successfully');
      setLists((prev) => prev.filter((list) => list.id !== listToDelete));
      setListToDelete(null);
    } catch (error: any) {
      console.error('Failed to delete list:', error);
      setErrorMessage(error.message || 'Failed to delete list');
      setErrorModalVisible(true);
    }
  };

  const handleViewList = (listId: string, title: string) => {
    console.log('User tapped list:', listId, title);
    router.push(`/list/${listId}?title=${encodeURIComponent(title)}`);
  };

  const renderListItem = ({ item }: { item: MastodonList }) => {
    const listTitle = item.title;
    
    return (
      <View 
        style={[styles.listItem, { backgroundColor: theme.card, borderColor: theme.border }]}
        accessible={false}
        importantForAccessibility="no"
      >
        <TouchableOpacity
          style={styles.listItemContent}
          onPress={() => handleViewList(item.id, item.title)}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={listTitle}
          accessibilityHint="Double tap to view posts in this custom feed"
        >
          <IconSymbol
            ios_icon_name="list.bullet"
            android_material_icon_name="list"
            size={24}
            color={theme.primary}
            style={{ marginRight: 16 }}
          />
          <Text style={[styles.listTitle, { color: theme.text }]}>
            {listTitle}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeleteConfirm(item.id)}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`Delete custom feed: ${listTitle}`}
          accessibilityHint="Double tap to delete this custom feed"
        >
          <IconSymbol
            ios_icon_name="trash"
            android_material_icon_name="delete"
            size={20}
            color={theme.error}
          />
        </TouchableOpacity>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen
          options={{
            title: 'Custom Feeds',
            headerShown: true,
            headerBackTitle: 'Back',
          }}
        />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'Custom Feeds',
          headerShown: true,
          headerBackTitle: 'Back',
        }}
      />

      <FlatList
        data={lists}
        keyExtractor={(item) => item.id}
        renderItem={renderListItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              console.log('User pulled to refresh');
              setRefreshing(true);
              loadLists();
            }}
            tintColor={theme.text}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <IconSymbol
              ios_icon_name="list.bullet"
              android_material_icon_name="list"
              size={64}
              color={theme.textSecondary}
              style={{ marginBottom: 16 }}
            />
            <Text style={[styles.emptyText, { color: theme.text }]}>
              No custom feeds yet. Create a custom feed to organize accounts you follow!
            </Text>
          </View>
        }
        contentContainerStyle={lists.length === 0 ? styles.emptyListContent : styles.listContent}
      />

      {/* Create List Button */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: theme.primary }]}
        onPress={() => setCreateModalVisible(true)}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel="Create new custom feed"
        accessibilityHint="Double tap to create a new custom feed"
      >
        <IconSymbol
          ios_icon_name="plus"
          android_material_icon_name="add"
          size={24}
          color="#fff"
        />
      </TouchableOpacity>

      {/* Create List Modal */}
      <PromptModal
        visible={createModalVisible}
        title="New custom feed"
        fieldLabel="Custom feed name"
        confirmLabel="Create"
        defaultValue={unsavedName}
        onSubmit={handleCreateList}
        onCancel={() => setCreateModalVisible(false)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        visible={deleteConfirmVisible}
        title="Delete this custom feed?"
        message="This can’t be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteList}
        onCancel={() => {
          setDeleteConfirmVisible(false);
          setListToDelete(null);
        }}
      />

      {/* Error Modal */}
      <ConfirmModal
        visible={errorModalVisible}
        title="Something went wrong"
        message={errorMessage}
        confirmLabel="OK"
        onConfirm={() => setErrorModalVisible(false)}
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
  listContent: {
    padding: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  listItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  listTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  deleteButton: {
    padding: 8,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
});
