import { type FieldChanges } from '../../../types/FormField';
import {
  FLAG_EDITABLE,
  FLAG_MULTILINE,
  FLAG_NO_TOGGLE_TO_OFF,
  FLAG_READ_ONLY,
  FLAG_REQUIRED,
} from './fieldFlags';
import { getContent, OFF, readLines } from './getContent';
import { type Field, type FieldContent } from './readForm';

/** The same field with other properties. What it holds follows its default value as long as it is not filled in. */
export function getChangedField(
  field: Field,
  changes: Omit<FieldChanges, 'box' | 'fontSize'>,
): Field {
  const { defaultValue, isMultiline, isReadOnly, isRequired } = changes;
  const flags = [
    [FLAG_MULTILINE, isMultiline],
    [FLAG_READ_ONLY, isReadOnly],
    [FLAG_REQUIRED, isRequired],
  ].reduce<number>(
    (result, [flag, isSet]) =>
      isSet === undefined
        ? result
        : isSet
          ? result | Number(flag)
          : result & ~Number(flag),
    field.flags,
  );
  const options = changes.options
    ? getOptions(field, changes.options)
    : field.options;
  let changedField: Field = { ...field, flags, options };

  if (changes.options || isMultiline === false) {
    changedField = {
      ...changedField,
      ...getFittedContent(changedField, field.values),
      defaultContent: getDefaultContent(
        getFittedContent(changedField, field.defaultContent.values),
      ),
    };
  }
  if (defaultValue !== undefined) {
    const content = getFittedContent(changedField, [defaultValue]);
    const isFollowing =
      isEmpty(changedField) ||
      changedField.values.join() === changedField.defaultContent.values.join();

    changedField = {
      ...changedField,
      ...(isFollowing ? content : undefined),
      defaultContent: getDefaultContent(content),
    };
  }
  return changedField;
}

/** What a field holds when it is given these values, without those that it does not accept. */
export function getFittedContent(field: Field, values: string[]): FieldContent {
  const { flags, options, type, widgets } = field;
  const isAccepted = (value: string) =>
    type === 'text' ||
    (type === 'choice' && (flags & FLAG_EDITABLE) !== 0) ||
    options.some((option) => option.value === value) ||
    widgets.some(({ option }) => option === value);

  return getContent(
    { ...field, flags: flags & ~FLAG_NO_TOGGLE_TO_OFF },
    values
      .filter(isAccepted)
      .map((value) =>
        flags & FLAG_MULTILINE
          ? readLines(value)
          : readLines(value).replaceAll('\n', ' '),
      ),
  );
}

/** An empty field has no default value. */
function getDefaultContent(content: FieldContent): Field['defaultContent'] {
  return isEmpty(content)
    ? { valueKind: 0, values: [] }
    : { valueKind: content.valueKind, values: content.values };
}

/** Those that do not change keep the value that the file gives them, even with another text. */
function getOptions({ options }: Field, texts: string[]): Field['options'] {
  const labels = [
    ...new Set(texts.map((text) => text.trim()).filter((text) => text !== '')),
  ];

  return labels.map((label, index) => {
    const option = options.find((item) => item.label === label);
    const renamedOption =
      labels.length === options.length ? options[index] : undefined;

    if (option) {
      return option;
    }
    return renamedOption &&
      renamedOption.label !== renamedOption.value &&
      !labels.includes(renamedOption.label)
      ? { ...renamedOption, label }
      : { label, value: label };
  });
}

function isEmpty({ values }: Pick<FieldContent, 'values'>): boolean {
  return values.every((value) => value === '' || value === OFF);
}
