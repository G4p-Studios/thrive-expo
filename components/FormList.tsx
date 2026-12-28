import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { IconSymbol } from '@/components/IconSymbol';
import MenuButton from '@/components/MenuButton';
import { colors } from '@/styles/commonStyles';
import type { FormListProps, FormRow } from './form';

type Theme = typeof colors.light | typeof colors.dark;

/**
 * A form or settings screen, from a description of its rows. iPhones draw it the
 * way they draw their own Settings: see FormList.ios.tsx.
 */
export default function FormList({ sections }: FormListProps) {
  const theme: Theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {sections.map(section => (
        <View key={section.key} style={styles.section}>
          {section.title ? (
            <Text
              style={[styles.sectionTitle, { color: theme.textSecondary }]}
              accessibilityRole="header"
            >
              {section.title}
            </Text>
          ) : null}
          {section.rows.map(row => (
            <Row key={row.key} row={row} theme={theme} />
          ))}
          {section.footer ? (
            <Text style={[styles.footer, { color: theme.textSecondary }]}>{section.footer}</Text>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

function Title({ row, theme }: { row: { label: string; hint?: string }; theme: Theme }) {
  return (
    <View style={styles.text}>
      <Text style={[styles.label, { color: theme.text }]} accessible={false}>
        {row.label}
      </Text>
      {row.hint ? (
        <Text style={[styles.hint, { color: theme.textSecondary }]} accessible={false}>
          {row.hint}
        </Text>
      ) : null}
    </View>
  );
}

function Icon({ row, color }: { row: { ios?: string; android?: any }; color: string }) {
  if (!row.android) return null;
  return (
    <IconSymbol
      ios_icon_name={row.ios}
      android_material_icon_name={row.android}
      size={24}
      color={color}
      accessible={false}
    />
  );
}

/** One of several choices, each with a mark to show whether it is the one. */
function Mark({
  label,
  hint,
  selected,
  theme,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  theme: Theme;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.row, { borderBottomColor: theme.border }]}
      onPress={onPress}
      accessible={true}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      aria-checked={selected}
    >
      <IconSymbol
        ios_icon_name={selected ? 'largecircle.fill.circle' : 'circle'}
        android_material_icon_name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
        size={22}
        color={selected ? theme.primary : theme.textSecondary}
        accessible={false}
      />
      <Title row={{ label, hint }} theme={theme} />
    </TouchableOpacity>
  );
}

function Row({ row, theme }: { row: FormRow; theme: Theme }) {
  const rowStyle = [styles.row, { borderBottomColor: theme.border }];

  switch (row.type) {
    case 'link':
      return (
        <TouchableOpacity
          style={rowStyle}
          onPress={row.onPress}
          disabled={row.disabled}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={row.value ? `${row.label}, ${row.value}` : row.label}
          accessibilityHint={row.hint}
        >
          {row.avatar ? (
            <Image source={{ uri: row.avatar }} style={styles.avatar} accessible={false} />
          ) : (
            <Icon row={row} color={theme.primary} />
          )}
          <Title row={row} theme={theme} />
          {row.value ? (
            <Text style={[styles.value, { color: theme.textSecondary }]} accessible={false}>
              {row.value}
            </Text>
          ) : null}
          <IconSymbol
            ios_icon_name="chevron.right"
            android_material_icon_name="arrow-forward"
            size={20}
            color={theme.textSecondary}
            accessible={false}
          />
        </TouchableOpacity>
      );

    case 'button': {
      const color = row.destructive ? theme.error : theme.primary;
      return (
        <TouchableOpacity
          style={[rowStyle, row.disabled && styles.disabled]}
          onPress={row.onPress}
          disabled={row.disabled}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={row.label}
          accessibilityHint={row.hint}
          accessibilityState={{ disabled: !!row.disabled }}
        >
          <Icon row={row} color={color} />
          <Text style={[styles.label, { color }]} accessible={false}>
            {row.label}
          </Text>
        </TouchableOpacity>
      );
    }

    case 'switch':
      return (
        <View style={rowStyle}>
          <Icon row={row} color={theme.primary} />
          <Title row={row} theme={theme} />
          <Switch
            value={row.value}
            onValueChange={row.onChange}
            disabled={row.disabled}
            trackColor={{ false: theme.border, true: theme.primary }}
            thumbColor="#fff"
            accessible={true}
            accessibilityRole="switch"
            accessibilityLabel={row.label}
            accessibilityHint={row.hint}
            accessibilityState={{ checked: row.value, disabled: !!row.disabled }}
          />
        </View>
      );

    case 'picker': {
      const current = row.options.find(option => option.value === row.value)?.label ?? '';
      return (
        <View style={rowStyle}>
          <Title row={row} theme={theme} />
          <MenuButton
            label={`${row.label}: ${current}`}
            hint={row.hint}
            text={current}
            color={theme.primary}
            disabled={row.disabled}
            items={row.options.map(option => ({
              key: option.value,
              label: option.label,
              hint: option.hint,
              selected: option.value === row.value,
              onPress: () => row.onChange(option.value),
            }))}
          />
        </View>
      );
    }

    case 'options':
      return (
        <View accessibilityRole="radiogroup" accessibilityLabel={row.label}>
          {row.options.map(option => (
            <Mark
              key={option.value}
              label={option.label}
              hint={option.hint}
              selected={option.value === row.value}
              theme={theme}
              onPress={() => row.onChange(option.value)}
            />
          ))}
        </View>
      );

    case 'menu':
      return (
        <View style={rowStyle}>
          <Title row={{ label: row.label, hint: row.value ?? row.hint }} theme={theme} />
          <MenuButton
            label={`Options for ${row.label}`}
            ios="ellipsis"
            android="more-horiz"
            color={theme.textSecondary}
            disabled={row.disabled}
            items={row.items}
          />
        </View>
      );

    case 'text':
      return (
        <TextInput
          style={[
            styles.input,
            row.multiline && styles.multiline,
            { color: theme.text, borderColor: theme.border, backgroundColor: theme.card },
          ]}
          value={row.value}
          onChangeText={row.onChange}
          onSubmitEditing={row.onSubmit}
          submitBehavior={row.multiline ? 'newline' : 'submit'}
          returnKeyType={row.onSubmit ? 'done' : undefined}
          multiline={row.multiline}
          placeholder={row.placeholder}
          placeholderTextColor={theme.textSecondary}
          editable={!row.disabled}
          accessible={true}
          accessibilityLabel={row.label}
          accessibilityHint={row.hint}
        />
      );

    case 'note':
      return (
        <Text style={[styles.footer, { color: row.error ? theme.error : theme.textSecondary }]}>
          {row.label}
        </Text>
      );
  }
}

const styles = StyleSheet.create({
  content: { paddingBottom: 48 },
  section: { paddingTop: 20 },
  sectionTitle: { fontSize: 13, fontWeight: '700', paddingHorizontal: 16, paddingBottom: 6 },
  footer: { fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  text: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 17 },
  value: { fontSize: 15 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  disabled: { opacity: 0.4 },
  input: {
    marginHorizontal: 16,
    marginVertical: 6,
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    fontSize: 16,
  },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
});
