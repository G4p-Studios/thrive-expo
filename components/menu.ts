/** One choice in a menu. */
export interface MenuItem {
  key: string;
  label: string;
  /** Shown under the label where there is room. iPhone menus have none. */
  hint?: string;
  /** SF Symbol. */
  ios?: string;
  /** Material icon. */
  android?: any;
  /** Shown in red, for things people should not hit by accident. */
  destructive?: boolean;
  /** Set on every item of a menu that picks one of several: ticks the current one. */
  selected?: boolean;
  onPress?: () => void;
  /** Makes this item open a menu of its own. */
  items?: MenuItem[];
}

export interface MenuButtonProps {
  /** What a screen reader calls the button. */
  label: string;
  hint?: string;
  /** Written on the button. Leave out for an icon alone. */
  text?: string;
  ios?: string;
  android?: any;
  color: string;
  size?: number;
  disabled?: boolean;
  items: MenuItem[];
}
