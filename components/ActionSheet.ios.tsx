import { useEffect, useRef } from 'react';
import { ActionSheetIOS, useColorScheme } from 'react-native';
import type { ActionSheetProps } from './ActionSheet';

/**
 * The system's own action sheet, for menus that aren't opened by a button of
 * their own. Where there is a button, use MenuButton instead.
 */
export default function ActionSheet({ visible, onClose, title, items }: ActionSheetProps) {
  const userInterfaceStyle = useColorScheme() === 'dark' ? 'dark' : 'light';

  // Read when it opens: it can't change once it is on screen.
  const latest = useRef({ onClose, title, items, userInterfaceStyle });
  useEffect(() => {
    latest.current = { onClose, title, items, userInterfaceStyle } as const;
  });

  useEffect(() => {
    if (!visible) return;
    const { title: shownTitle, items: shown, userInterfaceStyle: style } = latest.current;

    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: shownTitle,
        options: [
          ...shown.map(item => (item.selected ? `${item.label}, selected` : item.label)),
          'Cancel',
        ],
        cancelButtonIndex: shown.length,
        destructiveButtonIndex: shown.flatMap((item, index) => (item.destructive ? [index] : [])),
        userInterfaceStyle: style as 'light' | 'dark',
      },
      index => {
        latest.current.onClose();
        shown[index]?.onPress?.();
      }
    );
  }, [visible]);

  return null;
}
