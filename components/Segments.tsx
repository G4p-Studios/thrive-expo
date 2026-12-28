import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { colors } from '@/styles/commonStyles';

export interface SegmentsProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * Switches between a few views of the same screen. iPhones use the system's own
 * segmented control: see Segments.ios.tsx.
 */
export default function Segments<T extends string>({ options, value, onChange }: SegmentsProps<T>) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  return (
    <View style={[styles.tabs, { borderBottomColor: theme.border }]} accessibilityRole="tablist">
      {options.map(option => {
        const selected = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            style={[styles.tab, selected && { borderBottomColor: theme.primary }]}
            onPress={() => onChange(option.value)}
            accessible={true}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            aria-selected={selected}
          >
            <Text style={[styles.label, { color: selected ? theme.primary : theme.textSecondary }]}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1 },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  label: { fontSize: 15, fontWeight: '600' },
});
