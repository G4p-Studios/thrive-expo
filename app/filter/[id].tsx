import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import FormList from '@/components/FormList';
import KeyboardSafeView from '@/components/KeyboardSafeView';
import {
  getFilter,
  createFilter,
  updateFilter,
  deleteFilter,
  formatDateTime,
  type FilterKeywordInput,
} from '@/lib/mastodon';
import type { FilterAction, FilterContext } from '@/types/mastodon';

const CONTEXTS: { value: FilterContext; label: string; hint: string }[] = [
  { value: 'home', label: 'Home and custom feeds', hint: 'Your main timeline' },
  { value: 'notifications', label: 'Notifications', hint: 'Mentions, boosts and likes' },
  { value: 'public', label: 'Public timelines', hint: 'Local and federated' },
  { value: 'thread', label: 'Conversations', hint: 'Replies under a post' },
  { value: 'account', label: 'Profiles', hint: 'Posts shown on someone’s profile' },
];

const ACTIONS: { value: FilterAction; label: string; hint: string }[] = [
  { value: 'warn', label: 'Hide behind a warning', hint: 'You can still tap to read it' },
  { value: 'hide', label: 'Remove completely', hint: 'You will never see it' },
  { value: 'blur', label: 'Cover the media', hint: 'The text stays readable' },
];

/** `unchanged` leaves an existing filter's expiry alone. */
type ExpiryChoice = 'unchanged' | 'never' | number;

const EXPIRY_OPTIONS: { value: ExpiryChoice; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: 1800, label: 'In 30 minutes' },
  { value: 3600, label: 'In 1 hour' },
  { value: 21600, label: 'In 6 hours' },
  { value: 86400, label: 'In 1 day' },
  { value: 604800, label: 'In 1 week' },
];

export default function FilterEditorScreen() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = colorScheme === 'dark' ? colors.dark : colors.light;

  const isNew = id === 'new';

  const [title, setTitle] = useState('');
  const [keywords, setKeywords] = useState<FilterKeywordInput[]>([]);
  const [newKeyword, setNewKeyword] = useState('');
  const [contexts, setContexts] = useState<FilterContext[]>(['home']);
  const [action, setAction] = useState<FilterAction>('warn');
  const [expiry, setExpiry] = useState<ExpiryChoice>(isNew ? 'never' : 'unchanged');
  const [currentExpiresAt, setCurrentExpiresAt] = useState<string | null>(null);

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isNew || !id) return;

    let cancelled = false;

    (async () => {
      try {
        const filter = await getFilter(id);
        if (cancelled) return;

        setTitle(filter.title);
        setKeywords(
          filter.keywords.map(k => ({ id: k.id, keyword: k.keyword, wholeWord: k.wholeWord }))
        );
        setContexts(filter.context);
        setAction(filter.filterAction);
        setCurrentExpiresAt(filter.expiresAt);
      } catch (error: any) {
        if (!cancelled) setErrorMessage(error.message || 'Could not load this filter');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, isNew]);

  const toggleContext = (value: FilterContext) => {
    setContexts(prev =>
      prev.includes(value) ? prev.filter(c => c !== value) : [...prev, value]
    );
  };

  const addKeyword = () => {
    const trimmed = newKeyword.trim();
    if (!trimmed) return;
    setKeywords(prev => [...prev, { keyword: trimmed, wholeWord: false }]);
    setNewKeyword('');
  };

  const removeKeyword = (index: number) => {
    setKeywords(prev => {
      const target = prev[index];
      // Keywords the server knows about must be sent back marked for removal;
      // ones added in this session can simply be dropped.
      if (target?.id) {
        return prev.map((k, i) => (i === index ? { ...k, destroy: true } : k));
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const toggleWholeWord = (index: number) => {
    setKeywords(prev =>
      prev.map((k, i) => (i === index ? { ...k, wholeWord: !k.wholeWord } : k))
    );
  };

  const visibleKeywords = keywords
    .map((keyword, index) => ({ keyword, index }))
    .filter(entry => !entry.keyword.destroy);

  // A filter that already exists keeps its expiry unless a new one is chosen.
  const expiryOptions = [
    ...(isNew
      ? []
      : [
          {
            value: 'unchanged',
            label: currentExpiresAt ? formatDateTime(currentExpiresAt) : 'Never',
          },
        ]),
    ...EXPIRY_OPTIONS.filter(option => isNew || currentExpiresAt || option.value !== 'never').map(
      option => ({ value: String(option.value), label: option.label })
    ),
  ];

  const canSave =
    title.trim().length > 0 && contexts.length > 0 && visibleKeywords.length > 0 && !saving;

  const handleSave = useCallback(async () => {
    if (!canSave) return;

    setSaving(true);
    setErrorMessage('');
    try {
      const input = {
        title,
        context: contexts,
        filterAction: action,
        expiresIn: expiry === 'unchanged' ? undefined : expiry === 'never' ? null : expiry,
        keywords,
      };

      if (isNew) {
        await createFilter(input);
      } else if (id) {
        await updateFilter(id, input);
      }
      router.back();
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not save this filter');
    } finally {
      setSaving(false);
    }
  }, [canSave, title, contexts, action, expiry, keywords, isNew, id, router]);

  const handleDelete = useCallback(async () => {
    if (!id || isNew) return;

    setDeleting(true);
    setConfirmDelete(false);
    try {
      await deleteFilter(id);
      router.back();
    } catch (error: any) {
      setErrorMessage(error.message || 'Could not delete this filter');
      setDeleting(false);
    }
  }, [id, isNew, router]);

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: 'Filter', headerShown: true, headerBackTitle: 'Back' }} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardSafeView
      iosHandlesItself
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <Stack.Screen
        options={{
          title: isNew ? 'New filter' : 'Edit filter',
          headerShown: true,
          headerBackTitle: 'Back',
          headerRight: () => (
            <TouchableOpacity
              onPress={handleSave}
              disabled={!canSave}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Save filter"
              accessibilityState={{ disabled: !canSave }}
            >
              {saving ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Text
                  style={[
                    styles.saveText,
                    { color: canSave ? theme.primary : theme.textSecondary },
                  ]}
                >
                  Save
                </Text>
              )}
            </TouchableOpacity>
          ),
        }}
      />

      <FormList
        sections={[
          {
            key: 'name',
            title: 'Name',
            footer: 'Shown in place of posts this filter hides.',
            rows: [
              {
                type: 'text',
                key: 'name',
                label: 'Filter name',
                placeholder: 'For example: Film spoilers',
                value: title,
                onChange: setTitle,
              },
            ],
          },
          {
            key: 'words',
            title: 'Words to filter',
            footer:
              visibleKeywords.length === 0
                ? 'Add at least one word. A filter with no words does nothing.'
                : 'A word that matches as a whole word is not looked for inside longer ones.',
            rows: [
              ...visibleKeywords.map(({ keyword, index }) => ({
                type: 'menu' as const,
                key: keyword.id ?? `new-${index}`,
                label: keyword.keyword,
                value: keyword.wholeWord ? 'Whole word' : 'Anywhere',
                items: [
                  {
                    key: 'whole',
                    label: 'Match whole word only',
                    selected: !!keyword.wholeWord,
                    onPress: () => toggleWholeWord(index),
                  },
                  {
                    key: 'remove',
                    label: 'Remove',
                    ios: 'trash',
                    android: 'delete',
                    destructive: true,
                    onPress: () => removeKeyword(index),
                  },
                ],
              })),
              {
                type: 'text',
                key: 'new-word',
                label: 'New word or phrase',
                placeholder: 'Add a word or phrase',
                value: newKeyword,
                onChange: setNewKeyword,
                onSubmit: addKeyword,
              },
              {
                type: 'button',
                key: 'add',
                label: 'Add word',
                ios: 'plus',
                android: 'add',
                disabled: !newKeyword.trim(),
                onPress: addKeyword,
              },
            ],
          },
          {
            key: 'action',
            title: 'What should happen',
            rows: [
              {
                type: 'options',
                key: 'action',
                label: 'What should happen',
                value: action,
                options: ACTIONS,
                onChange: value => setAction(value as FilterAction),
              },
            ],
          },
          {
            key: 'contexts',
            title: 'Where it applies',
            footer:
              contexts.length === 0
                ? 'Choose at least one place for this filter to apply.'
                : undefined,
            rows: CONTEXTS.map(option => ({
              type: 'switch' as const,
              key: option.value,
              label: option.label,
              hint: option.hint,
              value: contexts.includes(option.value),
              onChange: () => toggleContext(option.value),
            })),
          },
          {
            key: 'expiry',
            rows: [
              {
                type: 'picker',
                key: 'expiry',
                label: 'Expires',
                value: String(expiry),
                options: expiryOptions,
                onChange: value =>
                  setExpiry(
                    value === 'never' || value === 'unchanged' ? value : Number(value)
                  ),
              },
            ],
          },
          ...(isNew
            ? []
            : [
                {
                  key: 'delete',
                  rows: [
                    {
                      type: 'button' as const,
                      key: 'delete',
                      label: 'Delete filter',
                      ios: 'trash',
                      android: 'delete',
                      destructive: true,
                      disabled: deleting,
                      onPress: () => setConfirmDelete(true),
                    },
                  ],
                },
              ]),
        ]}
      />

      <ConfirmModal
        visible={confirmDelete}
        title={`Delete “${title}”?`}
        message="Posts matching its words will start appearing again."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmModal
        visible={!!errorMessage}
        title="Something went wrong"
        message={errorMessage}
        confirmLabel="OK"
        onConfirm={() => setErrorMessage('')}
      />
    </KeyboardSafeView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  saveText: { fontSize: 16, fontWeight: '600' },
});
