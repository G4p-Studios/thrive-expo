import type { MenuItem } from './menu';

interface RowBase {
  key: string;
  label: string;
  /** A line of explanation under the label. Screen readers get it as a hint. */
  hint?: string;
  /** SF Symbol. */
  ios?: string;
  /** Material icon. */
  android?: any;
  disabled?: boolean;
}

export interface Choice {
  value: string;
  label: string;
  hint?: string;
}

/** One row of a form or settings screen. */
export type FormRow =
  /** Opens another screen. */
  | (RowBase & { type: 'link'; value?: string; avatar?: string; onPress: () => void })
  /** Does something straight away. */
  | (RowBase & { type: 'button'; destructive?: boolean; onPress: () => void })
  | (RowBase & { type: 'switch'; value: boolean; onChange: (value: boolean) => void })
  /** Picks one of a few short choices, from a menu. */
  | (RowBase & { type: 'picker'; value: string; options: Choice[]; onChange: (value: string) => void })
  /** Picks one of a few choices that need explaining, all shown at once. */
  | (RowBase & { type: 'options'; value: string; options: Choice[]; onChange: (value: string) => void })
  /** Opens a menu of things to do with this row. */
  | (RowBase & { type: 'menu'; value?: string; items: MenuItem[] })
  | (RowBase & {
      type: 'text';
      value: string;
      placeholder?: string;
      multiline?: boolean;
      onChange: (value: string) => void;
      onSubmit?: () => void;
    })
  | { type: 'note'; key: string; label: string; error?: boolean };

export interface FormSection {
  key: string;
  title?: string;
  /** Explains the section, in small print underneath. */
  footer?: string;
  rows: FormRow[];
}

export interface FormListProps {
  sections: FormSection[];
}
