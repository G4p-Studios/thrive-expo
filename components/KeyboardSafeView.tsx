import React from 'react';
import { KeyboardAvoidingView, type ViewProps } from 'react-native';

export interface KeyboardSafeViewProps extends ViewProps {
  /** How Android makes room, where it doesn't already do so by itself. */
  androidBehavior?: 'height';
  /** For contents that make room by themselves on iPhone, as FormList does. */
  iosHandlesItself?: boolean;
}

/**
 * Keeps its contents above the keyboard, for screens and sheets that reach the
 * bottom of the window. iPhones have their own: see KeyboardSafeView.ios.tsx.
 */
export default function KeyboardSafeView({
  androidBehavior,
  iosHandlesItself: _iosHandlesItself,
  ...props
}: KeyboardSafeViewProps) {
  return <KeyboardAvoidingView behavior={androidBehavior} {...props} />;
}
