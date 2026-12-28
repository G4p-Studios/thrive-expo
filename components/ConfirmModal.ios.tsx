import { useEffect, useRef } from 'react';
import { Alert, type AlertButton } from 'react-native';
import type { ConfirmModalProps } from './ConfirmModal';

/**
 * The system's own alert: a question with an answer and a way out, or a message
 * with an OK button.
 *
 * One button is always highlighted. It is the answer, unless that would destroy
 * something. Then it is Cancel, because the highlighted button is also what the
 * Return key presses on a keyboard.
 */
export default function ConfirmModal(props: ConfirmModalProps) {
  const { visible } = props;

  // Read when it opens or is answered: it can't change once it is on screen.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!visible) return;
    const { title, message, confirmLabel, destructive, onCancel } = latest.current;

    const confirm: AlertButton = {
      text: confirmLabel,
      style: destructive ? 'destructive' : 'default',
      isPreferred: !destructive || !onCancel,
      onPress: () => latest.current.onConfirm(),
    };
    const cancel: AlertButton = {
      text: 'Cancel',
      style: 'cancel',
      isPreferred: destructive,
      onPress: () => latest.current.onCancel?.(),
    };

    Alert.alert(title, message || undefined, onCancel ? [cancel, confirm] : [confirm]);
  }, [visible]);

  return null;
}
