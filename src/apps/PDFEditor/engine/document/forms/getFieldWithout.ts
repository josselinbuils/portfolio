import { isToggle } from './applyFieldChange';
import { OFF } from './getContent';
import { type Field, removeWidgets, type Widget } from './readForm';

/**
 * The field without some of its places. When it holds the value of one of them,
 * it then holds the one of the place that replaces it, or nothing.
 */
export function getFieldWithout(
  field: Field,
  numbers: number[],
  replacement?: Widget,
): Field {
  const newField = removeWidgets(field, ({ number }) =>
    numbers.includes(number),
  );
  if (replacement) {
    newField.checked.push(false);
    newField.widgets.push(replacement);
  }
  const isLost = (value = '') =>
    isToggle(field) &&
    newField.widgets.length > 0 &&
    field.widgets.some(({ option }) => option === value) &&
    !newField.widgets.some(({ option }) => option === value);
  const newValue = replacement?.option ?? OFF;

  if (isLost(field.defaultContent.values[0])) {
    newField.defaultContent = replacement
      ? { ...field.defaultContent, values: [newValue] }
      : { valueKind: 0, values: [] };
  }
  if (isLost(field.values[0])) {
    newField.checked = newField.widgets.map(
      ({ option }) => option === newValue,
    );
    newField.values = [newValue];
  }
  return newField;
}
