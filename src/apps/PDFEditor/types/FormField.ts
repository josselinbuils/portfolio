import { type Box } from './Geometry';
import { type PageId } from './Page';

/** What can be changed in a field, and in its place on the page. */
export type FieldChanges = {
  box?: Box;
  defaultValue?: string;
  /** 0 lets the text fit its box. */
  fontSize?: number;
  isMultiline?: boolean;
  isReadOnly?: boolean;
  isRequired?: boolean;
  /** What a list shows. */
  options?: string[];
};

export type FieldId = number;

/** What belongs to one place of a field: changing it takes the place out of the field that it shares. */
export type FieldPlaceChanges = {
  hasBorder?: boolean;
  /** The place joins the field that has this name, if there is one. */
  name?: string;
  option?: string;
};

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
  /** What an empty form holds: a text, the value chosen in a list, or the option that is checked. */
  defaultValue: string;
  hasBorder: boolean;
  /** The one of the field, that its other places share. */
  id: FieldId;
  isReadOnly: boolean;
  isRequired: boolean;
  /** What the author wrote for the reader, otherwise its name in the file. */
  label: string;
  /** In the file. */
  name: string;
  pageId: PageId;
  /** The one of this place. */
  widgetId: WidgetId;
};

export type NewField = {
  box: Box;
  /** Name of the group that a radio button joins. Without one, it starts a group. */
  group?: string;
  isMultiline?: boolean;
  type: 'checkbox' | 'choice' | 'radio' | 'text';
};

export type WidgetId = number;
