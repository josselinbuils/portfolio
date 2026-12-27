import { type FieldId } from '../../../types/FormField';
import { type Engine } from '../../core/Engine';
import { FLAG_BUTTON, FLAG_COMBO_BOX, FLAG_RADIO } from './fieldFlags';
import { type Field } from './readForm';
import { NAME_ERROR, renameField } from './renameField';
import { writeField } from './writeField';

const FAMILIES: Record<Field['type'], number> = {
  button: 1,
  checkbox: 2,
  choice: 5,
  radio: 3,
  signature: 7,
  text: 4,
};
const FAMILY_LIST = 6;
/** PDFium writes them itself. */
const FAMILY_FLAGS = FLAG_BUTTON | FLAG_COMBO_BOX | FLAG_RADIO;

/** What PDFium creates, without the flags of its kind. */
export const NEW_FIELD = {
  checked: [],
  defaultContent: { valueKind: 0, values: [] },
  flags: 0,
  maxLength: 0,
  options: [],
  selectedIndexes: [],
  valueKind: 0,
  values: [],
} satisfies Partial<Field>;

/**
 * Creates a field like another one, without any place yet. Its name is only
 * checked: `swapWidgets` gives it.
 */
export function createField(
  engine: Engine,
  model: Omit<Field, 'id' | 'label' | 'widgets'>,
): Field {
  const {
    document: { handle },
    pdfium,
  } = engine;
  const { flags, maxLength, name, type } = model;
  const isList = type === 'choice' && !(flags & FLAG_COMBO_BOX);

  const id: FieldId = pdfium.withMemory((allocator) =>
    pdfium.EPDFForm_CreateField(
      handle,
      isList ? FAMILY_LIST : FAMILIES[type],
      allocator.utf16(name),
      0,
    ),
  );

  if (!id) {
    throw new Error(NAME_ERROR);
  }
  const field: Field = {
    ...model,
    checked: [],
    id,
    label: name,
    widgets: [],
  };
  renameField(engine, id, crypto.randomUUID());

  if (maxLength > 0) {
    pdfium.EPDFForm_SetFieldMaxLen(handle, id, maxLength);
  }
  writeField(engine, field, {
    ...NEW_FIELD,
    flags: flags & FAMILY_FLAGS,
    type,
  });
  return field;
}
