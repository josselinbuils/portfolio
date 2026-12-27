import {
  FLAG_COMBO_BOX,
  FLAG_EDITABLE,
  FLAG_MULTILINE,
  FLAG_MULTIPLE,
  FLAG_NO_TOGGLE_TO_OFF,
} from './fieldFlags';
import { type Field, type FieldContent } from './readForm';

/** What a field to check holds when nothing is checked. */
export const OFF = 'Off';

const KIND_NONE = 0;
const KIND_SINGLE = 1;
const KIND_LIST = 2;

/** What to write in the field to give it these values. Throws when it does not accept them. */
export function getContent(
  { flags, maxLength, options, type, widgets }: Field,
  values: string[],
): FieldContent {
  const [value = ''] = values;
  const content = { checked: [], selectedIndexes: [], valueKind: KIND_SINGLE };
  const hasFlag = (flag: number) => (flags & flag) !== 0;

  switch (type) {
    case 'checkbox':
    case 'radio': {
      const checked = widgets.map(
        ({ option }) => value !== '' && option === value,
      );

      if (value !== '' && !checked.includes(true)) {
        throw new Error('This option is not one of the field.');
      }
      if (value === '' && type === 'radio' && hasFlag(FLAG_NO_TOGGLE_TO_OFF)) {
        throw new Error('One of these options has to stay checked.');
      }
      return { ...content, checked, values: [value || OFF] };
    }
    case 'choice': {
      const isComboBox = hasFlag(FLAG_COMBO_BOX);
      const getIndex = (text: string) =>
        options.findIndex((option) => option.value === text);
      // An empty text is no option at all, unless there is an empty one
      const choices = values.filter(
        (text) => text !== '' || getIndex(text) >= 0,
      );
      const indexes = choices.map(getIndex);

      if (choices.length > 1 && (isComboBox || !hasFlag(FLAG_MULTIPLE))) {
        throw new Error('Only one option of this field can be chosen.');
      }
      if (indexes.includes(-1) && !(isComboBox && hasFlag(FLAG_EDITABLE))) {
        throw new Error('This option is not one of the field.');
      }
      return {
        checked: [],
        selectedIndexes: indexes
          .filter((index) => index >= 0)
          .toSorted((a, b) => a - b),
        valueKind: [KIND_NONE, KIND_SINGLE][choices.length] ?? KIND_LIST,
        values: choices,
      };
    }
    case 'text':
      if (maxLength > 0 && value.length > maxLength) {
        throw new Error(`This field holds ${maxLength} characters at most.`);
      }
      if (value.includes('\n') && !hasFlag(FLAG_MULTILINE)) {
        throw new Error('This field only has one line.');
      }
      return { ...content, values: [value.replaceAll('\n', '\r')] };
    default:
      throw new Error('This field cannot be filled in.');
  }
}

/** The text of a field with the line breaks of the app. */
export function readLines(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}
