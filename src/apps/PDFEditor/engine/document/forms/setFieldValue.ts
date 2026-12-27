import { type StepId } from '../../../types/Document';
import { type FieldId } from '../../../types/FormField';
import { type Engine } from '../../core/Engine';
import { writeAnnotationText } from '../annotations/annotationProperties';
import {
  hasOriginalAppearance,
  restoreAppearance,
} from '../annotations/appearances';
import { getPendingChanges } from '../getPendingChanges';
import { drawField } from './drawField';
import { addFallbackFont } from './fallbackFont';
import { FLAG_READ_ONLY } from './fieldFlags';
import { getContent } from './getContent';
import { mapWidgets } from './mapWidgets';
import {
  type Field,
  type FieldContent,
  readFieldText,
  readForm,
} from './readForm';

const WRITING_ERROR = 'This field could not be filled in.';

export async function setFieldValue(
  engine: Engine,
  id: FieldId,
  value: string | string[],
  stepId?: StepId,
): Promise<void> {
  const { document, pdfium } = engine;
  const field = readForm(engine).find((item) => item.id === id);

  if (!field) {
    throw new Error('This field is not in the document any more.');
  }
  if (field.flags & FLAG_READ_ONLY) {
    throw new Error('This field can only be read.');
  }
  const changes = getPendingChanges(document);
  const content = getContent(field, [value].flat());
  const isOriginal = !mapWidgets(engine, field, (annotation) =>
    hasOriginalAppearance(engine, annotation),
  ).includes(false);

  // PDFium removes the text with its styles when it writes another one
  const richText = readFieldText(engine, field, 'RV');

  const undo = () => {
    writeContent(engine, field, field);
    changes.fieldChangeCount--;

    if (richText) {
      mapWidgets(engine, field, (annotation) =>
        writeAnnotationText(pdfium, annotation, 'RV', richText),
      );
    }

    if (isOriginal && !isToggle(field)) {
      mapWidgets(engine, field, (annotation) =>
        restoreAppearance(engine, annotation),
      );
    } else if (!isToggle(field)) {
      drawField(engine, field);
    }
  };
  let missingLetter = '';
  const redo = () => {
    changes.fieldChangeCount++;
    writeContent(engine, field, content);

    if (isToggle(field)) {
      return;
    }
    const result = drawField(engine, field);
    ({ missingLetter } = result);

    if (!result.isDrawn) {
      undo();
      throw new Error(
        missingLetter
          ? `The app has no font to write “${missingLetter}” in this field.`
          : WRITING_ERROR,
      );
    }
  };
  const apply = () =>
    document.journal.apply(
      {
        pages: [
          ...new Set(
            field.widgets.flatMap(({ pageId }) =>
              pageId === undefined ? [] : [pageId],
            ),
          ),
        ],
        redo,
        undo,
      },
      stepId,
    );

  try {
    apply();
  } catch (error) {
    if (!missingLetter) {
      throw error;
    }
    await addFallbackFont(pdfium);
    apply();
  }
}

/** Its states are all drawn in the file. */
function isToggle({ type }: Field): boolean {
  return type === 'checkbox' || type === 'radio';
}

function writeContent(
  engine: Engine,
  field: Field,
  { checked, selectedIndexes, valueKind, values }: FieldContent,
): void {
  const {
    document: { handle },
    pdfium,
  } = engine;
  const { id, type } = field;

  const isWritten = pdfium.withMemory(
    (allocator) =>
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
      (!isToggle(field) ||
        pdfium.EPDFForm_SetFieldWidgetsChecked(
          handle,
          id,
          allocator.ints(checked.map(Number)),
          checked.length,
          0,
          0,
          allocator.empty(4),
        )),
  );

  if (!isWritten) {
    throw new Error(WRITING_ERROR);
  }
}
