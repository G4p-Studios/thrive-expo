import React, { useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import {
  COLLECTION_DESCRIPTION_MAX_LENGTH,
  COLLECTION_NAME_MAX_LENGTH,
  stripHtml,
  type CollectionInput,
} from '@/lib/mastodon';
import type { MastodonCollection } from '@/types/mastodon';

interface CollectionFormProps {
  /** The collection to edit. Leave out to make a new one. */
  collection?: MastodonCollection;
  onSubmit: (input: CollectionInput) => Promise<void>;
  onClose: () => void;
}

/** Name and describe a collection. Mount it to open it, so it starts fresh each time. */
export default function CollectionForm({ collection, onSubmit, onClose }: CollectionFormProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const [name, setName] = useState(collection?.name ?? '');
  const [description, setDescription] = useState(
    collection?.description ? stripHtml(collection.description).trim() : ''
  );
  const [discoverable, setDiscoverable] = useState(collection?.discoverable ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const canSave = name.trim().length > 0 && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), discoverable });
    } catch (e: any) {
      const message = e.message || 'Could not save the collection';
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            {collection ? 'Edit collection' : 'New collection'}
          </Text>

          <Text style={[styles.label, { color: theme.text }]} accessible={false}>
            Name
          </Text>
          <TextInput
            style={inputStyle}
            value={name}
            onChangeText={setName}
            maxLength={COLLECTION_NAME_MAX_LENGTH}
            accessibilityLabel="Name"
            accessibilityHint={`Up to ${COLLECTION_NAME_MAX_LENGTH} characters`}
          />

          <Text style={[styles.label, { color: theme.text }]} accessible={false}>
            Description, optional
          </Text>
          <TextInput
            style={[inputStyle, styles.multiline]}
            value={description}
            onChangeText={setDescription}
            maxLength={COLLECTION_DESCRIPTION_MAX_LENGTH}
            multiline
            accessibilityLabel="Description, optional"
            accessibilityHint={`Up to ${COLLECTION_DESCRIPTION_MAX_LENGTH} characters`}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchText} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Text style={[styles.label, { color: theme.text }]}>Show on my profile</Text>
              <Text style={[styles.hint, { color: theme.textSecondary }]}>
                Anyone with the link can open it either way.
              </Text>
            </View>
            <Switch
              value={discoverable}
              onValueChange={setDiscoverable}
              trackColor={{ false: theme.border, true: theme.primary }}
              thumbColor="#fff"
              accessible={true}
              accessibilityRole="switch"
              accessibilityLabel="Show on my profile"
              accessibilityHint="Anyone with the link can open it either way"
              accessibilityState={{ checked: discoverable }}
            />
          </View>

          {error ? <Text style={[styles.hint, { color: theme.error }]}>{error}</Text> : null}

          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, { borderColor: theme.border }]}
              onPress={onClose}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.button,
                { backgroundColor: theme.primary, borderColor: theme.primary },
                !canSave && styles.disabled,
              ]}
              onPress={handleSave}
              disabled={!canSave}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={collection ? 'Save' : 'Create'}
              accessibilityState={{ disabled: !canSave, busy: saving }}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={[styles.buttonText, styles.saveText]}>
                  {collection ? 'Save' : 'Create'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  card: { borderRadius: 14, borderWidth: 1, padding: 20, gap: 8 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  label: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18 },
  input: { borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 8 },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 4 },
  switchText: { flex: 1, gap: 2 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 12 },
  button: { flex: 1, paddingVertical: 10, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  buttonText: { fontSize: 15, fontWeight: '600' },
  saveText: { color: '#FFFFFF' },
  disabled: { opacity: 0.5 },
});
