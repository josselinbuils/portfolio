import { type TextEdit, type TextStyle } from '../../../types/Text';

export type TextChanges = {
  /** For a text whose `isWrapped` is known. */
  isWrapped?: boolean;
  style?: Partial<TextStyle>;
  /** The whole of it. */
  text?: string;
};

/** A text being changed. */
export type TextSession = {
  getEdit: () => TextEdit;
  update: (changes: TextChanges) => Promise<TextEdit>;
};
