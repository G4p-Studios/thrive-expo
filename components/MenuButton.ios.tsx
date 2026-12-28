import React from 'react';
import { Host } from '@expo/ui';
import { HStack, Image, Menu, Text } from '@expo/ui/swift-ui';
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
import { renderNativeMenuItem } from './NativeMenuItems';
import type { MenuButtonProps } from './menu';

/** Apple's minimum touch target, less the room the buttons already have around them. */
const TARGET_HEIGHT = 36;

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
        {items.map(renderNativeMenuItem)}
      </Menu>
    </Host>
  );
}
