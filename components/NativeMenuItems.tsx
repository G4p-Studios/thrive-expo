import React from 'react';
import { Button, Menu, Toggle } from '@expo/ui/swift-ui';
import type { MenuItem } from './menu';

/**
 * How long the menu takes to close. The system runs a choice while the menu is
 * still on its way out, and iOS won't open the camera, or another screen, on top
 * of something that is closing.
 */
const CLOSING_MS = 400;

/** One item of a system menu. iPhone only: import this from .ios.tsx files alone. */
export function renderNativeMenuItem(item: MenuItem): React.ReactElement {
  if (item.items) {
    return (
      <Menu key={item.key} label={item.label} systemImage={item.ios as any}>
        {item.items.map(renderNativeMenuItem)}
      </Menu>
    );
  }
  if (item.selected !== undefined) {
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
