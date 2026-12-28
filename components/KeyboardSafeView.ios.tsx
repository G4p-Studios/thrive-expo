import React, { useEffect, useState } from 'react';
import { Keyboard, useWindowDimensions, View, type KeyboardMetrics } from 'react-native';
import { keyboardOverlap } from '@/utils/keyboardOverlap';
import type { KeyboardSafeViewProps } from './KeyboardSafeView';

/**
 * Keeps its contents above the keyboard, for screens and sheets that reach the
 * bottom of the window.
 *
 * React Native's KeyboardAvoidingView measures from the top of its parent and
 * takes that for the top of the screen. A sheet, or a screen under a header,
 * starts further down, so it leaves too little room and the keyboard covers
 * whatever is at the bottom. Measuring up from the bottom has no such gap.
 */
export default function KeyboardSafeView({
  androidBehavior: _androidBehavior,
  iosHandlesItself,
  style,
  ...props
}: KeyboardSafeViewProps) {
  const { height: windowHeight } = useWindowDimensions();
  // Something else may have opened the keyboard before this appeared.
  const [keyboard, setKeyboard] = useState<KeyboardMetrics | undefined>(() => Keyboard.metrics());

  useEffect(() => {
    // "Will show" also comes when the keyboard changes size, for example for emoji.
    const shown = Keyboard.addListener('keyboardWillShow', event => {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboard(event.endCoordinates);
    });
    const hidden = Keyboard.addListener('keyboardWillHide', event => {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboard(undefined);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const covered = iosHandlesItself ? 0 : keyboardOverlap(keyboard, windowHeight);
  return <View style={[style, covered > 0 && { paddingBottom: covered }]} {...props} />;
}
