import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { colors } from '@/styles/commonStyles';

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  /** Leave out for a message that can only be acknowledged, such as an error. */
  onCancel?: () => void;
}

/**
 * A question with an answer and a way out, or a message with an OK button.
 * iPhones use the system's own: see ConfirmModal.ios.tsx.
 */
export default function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  destructive,
  busy,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const confirmColor = destructive ? theme.error : theme.primary;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel ?? onConfirm}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            {title}
          </Text>
          {message ? (
            <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
          ) : null}
          <View style={styles.buttons}>
            {onCancel && (
              <TouchableOpacity
                style={[styles.button, { borderColor: theme.border }]}
                onPress={onCancel}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.button, { backgroundColor: confirmColor, borderColor: confirmColor }]}
              onPress={onConfirm}
              disabled={busy}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              accessibilityState={{ disabled: !!busy, busy: !!busy }}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={[styles.buttonText, styles.confirmText]}>{confirmLabel}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 28 },
  card: { borderRadius: 14, borderWidth: 1, padding: 20, gap: 10 },
  title: { fontSize: 18, fontWeight: '700' },
  message: { fontSize: 15, lineHeight: 20 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 12 },
  button: { flex: 1, paddingVertical: 10, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  buttonText: { fontSize: 15, fontWeight: '600' },
  confirmText: { color: '#FFFFFF' },
});
