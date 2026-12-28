import { requireNativeView } from 'expo';
import * as React from 'react';
import type { ViewProps } from 'react-native';

const NativeView: React.ComponentType<ViewProps> = requireNativeView(
  'AccessibilityFocus',
  'VisibleAccessibilityFrameView'
);

/**
 * An accessibility element for content that can be taller than the screen. It
 * takes the usual accessibility props, and reports only its on-screen part to
 * VoiceOver.
 */
export default function VisibleAccessibilityFrameView(props: ViewProps) {
  return <NativeView {...props} />;
}
