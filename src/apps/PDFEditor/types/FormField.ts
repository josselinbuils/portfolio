import { type Box } from './Geometry';
import { type PageId } from './Page';

export type FieldId = number;

/** A place of a page where a field is filled in. The same field can have several. */
export type FormField = (
  | {
      /** In points. 0 lets the text fit its box. */
      fontSize: number;
      isMultiline: boolean;
      isPassword: boolean;
      maxLength?: number;
      type: 'text';
      value: string;
    }
  | {
      isChecked: boolean;
      /** Value that checks this place. */
      option: string;
      type: 'checkbox' | 'radio';
    }
  | {
      isEditable: boolean;
      isMultiple: boolean;
      options: { label: string; value: string }[];
      type: 'choice';
      values: string[];
    }
  | { type: 'button' | 'signature' }
) & {
  box: Box;
  /** The one of the field, that its other places share. */
  id: FieldId;
  isReadOnly: boolean;
  isRequired: boolean;
  /** What the author wrote for the reader, otherwise its name in the file. */
  label: string;
  pageId: PageId;
};
