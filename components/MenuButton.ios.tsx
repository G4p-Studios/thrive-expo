import React from 'react';
import { Host } from '@expo/ui';
import { Button, HStack, Image, Menu, Text, Toggle } from '@expo/ui/swift-ui';
import {
  accessibilityHint,
  accessibilityLabel,
  contentShape,
  disabled as disabledModifier,
  font,
  foregroundStyle,
  frame,
  menuOrder,
  opacity,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import type { MenuButtonProps, MenuItem } from './menu';

/** Apple's minimum touch target, less the room the buttons already have around them. */
const TARGET_HEIGHT = 36;

/**
 * How long the menu takes to close. The system runs a choice while the menu is
 * still on its way out, and iOS won't open the camera, or another screen, on top
 * of something that is closing.
 */
const CLOSING_MS = 400;

function renderItem(item: MenuItem): React.ReactElement {
  if (item.items) {
    return (
      <Menu key={item.key} label={item.label} systemImage={item.ios}>
        {item.items.map(renderItem)}
      </Menu>
    );
  }
  if (item.selected !== undefined) {
    // In a menu, a toggle is an item with a tick beside it.
    return (
      <Toggle
        key={item.key}
        label={item.label}
        systemImage={item.ios as any}
        isOn={item.selected}
        onIsOnChange={() => item.onPress?.()}
      />
    );
  }
  return (
    <Button
      key={item.key}
      label={item.label}
      systemImage={item.ios as any}
      role={item.destructive ? 'destructive' : undefined}
      onPress={() => {
        if (item.onPress) setTimeout(item.onPress, CLOSING_MS);
      }}
    />
  );
}

/**
 * A button that opens the system's own menu.
 *
 * Being the real thing, it needs no accessibility work: VoiceOver, Voice Control
 * and Switch Control already know how to use it.
 */
export default function MenuButton({
  label,
  hint,
  text,
  ios,
  color,
  size = 24,
  disabled,
  items,
}: MenuButtonProps) {
  return (
    <Host matchContents>
      <Menu
        label={
          <HStack
            spacing={6}
            modifiers={[
              frame({ minWidth: size, minHeight: TARGET_HEIGHT }),
              contentShape(shapes.rectangle()),
            ]}
          >
            {ios ? <Image systemName={ios as any} size={size - 2} color={color} /> : <></>}
            {text ? (
              <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(color)]}>
                {text}
              </Text>
            ) : (
              <></>
            )}
          </HStack>
        }
        modifiers={[
          accessibilityLabel(label),
          ...(hint ? [accessibilityHint(hint)] : []),
          // Otherwise iOS turns the list upside down when it opens upwards.
          menuOrder('fixed'),
          disabledModifier(!!disabled),
          opacity(disabled ? 0.4 : 1),
        ]}
      >
        {items.map(renderItem)}
      </Menu>
    </Host>
  );
}
