import { View } from 'react-native';
import type { ViewProps } from 'react-native';

/**
 * Only VoiceOver has trouble with elements taller than the screen, so everywhere
 * but iOS this is a plain View. See VisibleAccessibilityFrameView.ios.tsx.
 */
export default function VisibleAccessibilityFrameView(props: ViewProps) {
  return <View {...props} />;
}
