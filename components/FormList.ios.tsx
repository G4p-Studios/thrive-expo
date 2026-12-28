import React, { useEffect, useRef } from 'react';
import { Image as RNImage, StyleSheet, useColorScheme } from 'react-native';
import { Host } from '@expo/ui';
import {
  Button,
  Form,
  HStack,
  Image,
  Menu,
  Picker,
  RNHostView,
  Section,
  Spacer,
  Text,
  TextField,
  Toggle,
  useNativeState,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityHint,
  accessibilityLabel,
  accessibilityValue,
  contentShape,
  disabled,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  onSubmit,
  pickerStyle,
  scrollDismissesKeyboard,
  shapes,
  submitLabel,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { colors } from '@/styles/commonStyles';
import { renderNativeMenuItem } from './NativeMenuItems';
import type { Choice, FormListProps, FormRow } from './form';

const PRIMARY = foregroundStyle({ type: 'hierarchical', style: 'primary' });
const SECONDARY = foregroundStyle({ type: 'hierarchical', style: 'secondary' });

/**
 * A form or settings screen, drawn by the system like the iPhone's own Settings.
 *
 * It fills the screen, scrolls, and keeps clear of the keyboard and tab bar by
 * itself, so put it in a plain View rather than in a ScrollView.
 */
export default function FormList({ sections }: FormListProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  return (
    <Host style={styles.fill}>
      <Form modifiers={[tint(theme.primary), scrollDismissesKeyboard('interactively')]}>
        {sections.map(section => (
          <Section
            key={section.key}
            title={section.title}
            footer={section.footer ? <Text>{section.footer}</Text> : undefined}
          >
            {section.rows.map(row => (
              <Row key={row.key} row={row} theme={theme} />
            ))}
          </Section>
        ))}
      </Form>
    </Host>
  );
}

/** What VoiceOver says. The row's own text, icons and all, is left out of it. */
function spoken(row: { label: string; hint?: string; value?: string }) {
  return [
    accessibilityLabel(row.label),
    ...(row.value ? [accessibilityValue(row.value)] : []),
    ...(row.hint ? [accessibilityHint(row.hint)] : []),
  ];
}

function Title({ label, hint }: { label: string; hint?: string }) {
  return (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[PRIMARY]}>{label}</Text>
      {hint ? <Text modifiers={[font({ textStyle: 'footnote' }), SECONDARY]}>{hint}</Text> : <></>}
    </VStack>
  );
}

function Icon({ name, color }: { name?: string; color: string }) {
  if (!name) return <></>;
  return (
    <Image
      systemName={name as any}
      size={19}
      color={color}
      modifiers={[frame({ width: 28 }), accessibilityHidden()]}
    />
  );
}

function Row({ row, theme }: { row: FormRow; theme: typeof colors.light | typeof colors.dark }) {
  switch (row.type) {
    case 'link':
      return (
        <Button onPress={row.onPress} modifiers={[...spoken(row), disabled(!!row.disabled)]}>
          <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
            {row.avatar ? (
              <RNHostView matchContents>
                <RNImage source={{ uri: row.avatar }} style={styles.avatar} accessible={false} />
              </RNHostView>
            ) : (
              <Icon name={row.ios} color={theme.primary} />
            )}
            <Title label={row.label} hint={row.hint} />
            <Spacer />
            {row.value ? <Text modifiers={[SECONDARY]}>{row.value}</Text> : <></>}
            <Image systemName="chevron.right" size={13} color={theme.textSecondary} />
          </HStack>
        </Button>
      );

    case 'button':
      return (
        <Button
          label={row.label}
          systemImage={row.ios as any}
          role={row.destructive ? 'destructive' : undefined}
          onPress={row.onPress}
          modifiers={[...spoken(row), disabled(!!row.disabled)]}
        />
      );

    case 'switch':
      return (
        <Toggle
          isOn={row.value}
          onIsOnChange={row.onChange}
          // Its value is its own: on or off.
          modifiers={[...spoken({ label: row.label, hint: row.hint }), disabled(!!row.disabled)]}
        >
          <HStack spacing={12}>
            <Icon name={row.ios} color={theme.primary} />
            <Title label={row.label} hint={row.hint} />
          </HStack>
        </Toggle>
      );

    case 'picker':
      return (
        <Picker
          label={<Title label={row.label} hint={row.hint} />}
          selection={row.value}
          onSelectionChange={value => row.onChange(String(value))}
          modifiers={[
            pickerStyle('menu'),
            ...spoken({ label: row.label, hint: row.hint }),
            disabled(!!row.disabled),
          ]}
        >
          {row.options.map(option => (
            <Text key={option.value} modifiers={[tag(option.value)]}>
              {option.label}
            </Text>
          ))}
        </Picker>
      );

    case 'options':
      return (
        <>
          {row.options.map(option => (
            <Option
              key={option.value}
              option={option}
              selected={option.value === row.value}
              color={theme.primary}
              onPress={() => row.onChange(option.value)}
            />
          ))}
        </>
      );

    case 'menu':
      return (
        <Menu
          label={
            <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
              <Title label={row.label} hint={row.hint} />
              <Spacer />
              {row.value ? <Text modifiers={[SECONDARY]}>{row.value}</Text> : <></>}
              <Image systemName="ellipsis" size={15} color={theme.textSecondary} />
            </HStack>
          }
          modifiers={[...spoken(row), disabled(!!row.disabled)]}
        >
          {row.items.map(renderNativeMenuItem)}
        </Menu>
      );

    case 'text':
      return <TextRow row={row} />;

    case 'note':
      return <Text modifiers={[row.error ? foregroundStyle(theme.error) : SECONDARY]}>{row.label}</Text>;
  }
}

function Option({
  option,
  selected,
  color,
  onPress,
}: {
  option: Choice;
  selected: boolean;
  color: string;
  onPress: () => void;
}) {
  return (
    <Button
      onPress={onPress}
      modifiers={[...spoken(option), ...(selected ? [accessibilityAddTraits(['isSelected'])] : [])]}
    >
      <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
        <Title label={option.label} hint={option.hint} />
        <Spacer />
        {selected ? <Image systemName="checkmark" size={16} color={color} /> : <></>}
      </HStack>
    </Button>
  );
}

function TextRow({ row }: { row: Extract<FormRow, { type: 'text' }> }) {
  const text = useNativeState(row.value);
  // The field owns its text while someone types, and tells us a moment later.
  // Only a value it didn't send is a change from outside, such as clearing it.
  const fromField = useRef(row.value);

  useEffect(() => {
    if (row.value === fromField.current) return;
    fromField.current = row.value;
    text.set(row.value);
  }, [row.value, text]);

  return (
    <TextField
      text={text}
      placeholder={row.placeholder}
      axis={row.multiline ? 'vertical' : 'horizontal'}
      onTextChange={value => {
        fromField.current = value;
        row.onChange(value);
      }}
      modifiers={[
        accessibilityLabel(row.label),
        ...(row.hint ? [accessibilityHint(row.hint)] : []),
        ...(row.multiline ? [lineLimit({ min: 3, max: 10 })] : []),
        ...(row.onSubmit ? [submitLabel('done'), onSubmit(row.onSubmit)] : []),
        disabled(!!row.disabled),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
});
