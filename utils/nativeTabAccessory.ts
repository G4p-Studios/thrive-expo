import { Platform } from 'react-native';

/**
 * Whether the tab bar has a place of its own for the mini player, as in Apple
 * Music. Before iOS 26, and everywhere else, it goes along the bottom instead.
 */
export const HAS_TAB_ACCESSORY =
  Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;
