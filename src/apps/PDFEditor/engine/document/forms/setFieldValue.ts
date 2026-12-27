import { type StepId } from '../../../types/Document';
import { type FieldId } from '../../../types/FormField';
import { type Engine } from '../../core/Engine';
import { writeAnnotationText } from '../annotations/annotationProperties';
import { getPendingChanges } from '../getPendingChanges';
import { applyFieldChange, isToggle } from './applyFieldChange';
import { FLAG_READ_ONLY } from './fieldFlags';
import { getContent } from './getContent';
import { getFieldPages, mapWidgets } from './mapWidgets';
import {
  type Field,
  type FieldContent,
  readFieldText,
  readForm,
} from './readForm';
import { withForm } from './withForm';

const WRITING_ERROR = 'This field could not be filled in.';

export async function setFieldValue(
  engine: Engine,
  id: FieldId,
  value: string | string[],
  stepId?: StepId,
): Promise<void> {
  const field = readForm(engine).find((item) => item.id === id);

  if (!field) {
    throw new Error('This field is not in the document any more.');
  }
  if (field.flags & FLAG_READ_ONLY) {
    throw new Error('This field can only be read.');
  }
  const content = getContent(field, [value].flat());

  // PDFium removes the text with its styles when it writes another one
  const richText = readFieldText(engine, field, 'RV');

  await applyFieldChange(
    engine,
    field,
    {
      error: WRITING_ERROR,
      pages: getFieldPages([field]),
      redo: () => writeContent(engine, field, content),
      undo: () => {
        writeContent(engine, field, field);

        if (richText) {
          mapWidgets(engine, field, (annotation) =>
            writeAnnotationText(engine.pdfium, annotation, 'RV', richText),
          );
        }
      },
    },
    stepId,
  );
}

/** The places that were added to the field since then show what it holds. */
export function writeContent(
  engine: Engine,
  field: Pick<Field, 'id' | 'type' | 'widgets'>,
  content: FieldContent,
): void {
  const {
    document: { handle },
    pdfium,
  } = engine;
  const { id, type } = field;
  const { selectedIndexes, valueKind, values } = content;

  const isWritten = pdfium.withMemory((allocator) => {
    const states = isToggle(field) ? getStates(engine, field, content) : [];

    return (
      pdfium.EPDFForm_SetFieldValue(
        handle,
        id,
        valueKind,
        allocator.ints(values.map((value) => allocator.utf16(value))),
        values.length,
      ) &&
      (type !== 'choice' ||
        pdfium.EPDFForm_SetFieldSelectedIndices(
          handle,
          id,
          allocator.ints(selectedIndexes),
          selectedIndexes.length,
        )) &&
      (states.length === 0 ||
        pdfium.EPDFForm_SetFieldWidgetsChecked(
          handle,
          id,
          allocator.ints(states),
          states.length,
          0,
          0,
          allocator.empty(4),
        ))
    );
  });

  if (!isWritten) {
    throw new Error(WRITING_ERROR);
  }
}

/** For each place of the field in PDFium, even deleted. */
function getStates(
  { document, pdfium }: Engine,
  { id, widgets }: Pick<Field, 'id' | 'widgets'>,
  { checked, values: [value] }: FieldContent,
): number[] {
  const { splitFields } = getPendingChanges(document);
  const states = new Map(
    widgets.map(({ number }, index) => [
      splitFields.get(number) ?? number,
      checked[index],
    ]),
  );

  return (
    withForm(pdfium, document.handle, (form) => {
      const field = pdfium.EPDFForm_GetFieldIndexByObjNum(form, id);

      return Array.from(
        { length: pdfium.EPDFForm_CountFieldWidgets(form, field) },
        (_, index) =>
          Number(
            states.get(
              pdfium.EPDFForm_GetFieldWidgetObjNum(form, field, index),
            ) ??
              pdfium.readText('utf-8', (buffer, size) =>
                pdfium.EPDFForm_GetFieldWidgetOnState(
                  form,
                  field,
                  index,
                  buffer,
                  size,
                ),
              ) === value,
          ),
      );
    }) ?? []
  );
}
