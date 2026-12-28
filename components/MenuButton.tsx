import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import ActionSheet from '@/components/ActionSheet';
import { IconSymbol } from '@/components/IconSymbol';
import type { MenuButtonProps, MenuItem } from './menu';

/** A button that opens a menu. iPhones use the system's own: see MenuButton.ios.tsx. */
export default function MenuButton({
  label,
  hint,
  text,
  ios,
  android,
  color,
  size = 24,
  disabled,
  items,
}: MenuButtonProps) {
  const [open, setOpen] = useState<{ title: string; items: MenuItem[] } | null>(null);

  return (
    <>
      <TouchableOpacity
        style={[styles.button, disabled && styles.disabled]}
        onPress={() => setOpen({ title: label, items })}
        disabled={disabled}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: !!disabled }}
      >
        {android ? (
          <IconSymbol
            ios_icon_name={ios}
            android_material_icon_name={android}
            size={size}
            color={color}
            accessible={false}
          />
        ) : null}
        {text ? <Text style={[styles.text, { color }]}>{text}</Text> : null}
      </TouchableOpacity>

      <ActionSheet
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={open?.title}
        items={(open?.items ?? []).map(item =>
          item.items
            ? { ...item, onPress: () => setOpen({ title: item.label, items: item.items! }) }
            : item
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  text: { fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
});
