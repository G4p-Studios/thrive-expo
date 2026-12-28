import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/styles/commonStyles';
import { IconSymbol } from '@/components/IconSymbol';

export interface Option<T> {
  value: T;
  label: string;
  hint?: string;
  ios?: string;
  android?: any;
}

interface OptionSheetProps<T> {
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/** Choose one of several. Mount it to open it. */
export default function OptionSheet<T extends string | number | null>({
  title,
  options,
  selected,
  onSelect,
  onClose,
}: OptionSheetProps<T>) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              borderColor: theme.border,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            {title}
          </Text>
          <ScrollView>
            {options.map(option => {
              const isSelected = option.value === selected;
              return (
                <TouchableOpacity
                  key={String(option.value)}
                  style={styles.row}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  accessible={true}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityHint={option.hint}
                  accessibilityState={{ selected: isSelected, checked: isSelected }}
                >
                  {option.ios ? (
                    <IconSymbol
                      ios_icon_name={option.ios}
                      android_material_icon_name={option.android}
                      size={22}
                      color={isSelected ? theme.primary : theme.textSecondary}
                      accessible={false}
                    />
                  ) : null}
                  <View style={styles.rowText}>
                    <Text style={[styles.label, { color: isSelected ? theme.primary : theme.text }]}>
                      {option.label}
                    </Text>
                    {option.hint ? (
                      <Text style={[styles.hint, { color: theme.textSecondary }]}>{option.hint}</Text>
                    ) : null}
                  </View>
                  {isSelected && (
                    <IconSymbol
                      ios_icon_name="checkmark"
                      android_material_icon_name="check"
                      size={20}
                      color={theme.primary}
                      accessible={false}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TouchableOpacity
            style={[styles.cancel, { borderColor: theme.border }]}
            onPress={onClose}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={[styles.label, { color: theme.text }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '85%',
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  title: { fontSize: 17, fontWeight: '600', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowText: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 17 },
  cancel: { alignItems: 'center', paddingVertical: 12, borderWidth: 1, borderRadius: 20, marginTop: 8 },
});
