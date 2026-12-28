import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import KeyboardSafeView from '@/components/KeyboardSafeView';
import { colors } from '@/styles/commonStyles';

export interface PromptModalProps {
  visible: boolean;
  title: string;
  message?: string;
  /** What screen readers call the text field, where it isn't the system's own. */
  fieldLabel: string;
  confirmLabel: string;
  /** What the field starts with. */
  defaultValue?: string;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}

/** Asks for a line of text. iPhones use the system's own: see PromptModal.ios.tsx. */
export default function PromptModal(props: PromptModalProps) {
  // Starts afresh each time it opens.
  return props.visible ? <Prompt {...props} /> : null;
}

function Prompt({
  title,
  message,
  fieldLabel,
  confirmLabel,
  defaultValue = '',
  onSubmit,
  onCancel,
}: PromptModalProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const [text, setText] = useState(defaultValue);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardSafeView style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            {title}
          </Text>
          {message ? (
            <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
          ) : null}
          <TextInput
            style={[
              styles.input,
              { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
            ]}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => onSubmit(text)}
            autoFocus
            accessibilityLabel={fieldLabel}
          />
          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, { borderColor: theme.border }]}
              onPress={onCancel}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              onPress={() => onSubmit(text)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
            >
              <Text style={[styles.buttonText, styles.confirmText]}>{confirmLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  card: { borderRadius: 14, borderWidth: 1, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '700' },
  message: { fontSize: 15, lineHeight: 21 },
  input: { borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 16 },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, paddingVertical: 12, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  buttonText: { fontSize: 15, fontWeight: '600' },
  confirmText: { color: '#FFFFFF' },
});
