import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import type { SegmentsProps } from './Segments';

/** The system's own segmented control, for a few views of the same screen. */
export default function Segments<T extends string>({ options, value, onChange }: SegmentsProps<T>) {
  return (
    <View style={styles.container}>
      <SegmentedControl
        values={options.map(option => option.label)}
        selectedIndex={options.findIndex(option => option.value === value)}
        onChange={({ nativeEvent }) => {
          const chosen = options[nativeEvent.selectedSegmentIndex];
          // It also reports the choice it was given to begin with.
          if (chosen && chosen.value !== value) onChange(chosen.value);
        }}
        style={styles.control}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 8 },
  control: { width: '100%' },
});
