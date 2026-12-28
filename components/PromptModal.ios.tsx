import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import type { PromptModalProps } from './PromptModal';

/** The system's own alert with a text field in it. */
export default function PromptModal(props: PromptModalProps) {
  const { visible } = props;

  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!visible) return;
    const { title, message, confirmLabel, defaultValue } = latest.current;

    Alert.prompt(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => latest.current.onCancel() },
        {
          text: confirmLabel,
          isPreferred: true,
          onPress: (text?: string) => latest.current.onSubmit(text ?? ''),
        },
      ],
      'plain-text',
      defaultValue
    );
  }, [visible]);

  return null;
}
