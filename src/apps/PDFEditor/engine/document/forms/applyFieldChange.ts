import { type StepId } from '../../../types/Document';
import { type Engine } from '../../core/Engine';
import { type Change } from '../../core/Journal';
import {
  hasOriginalAppearance,
  restoreAppearance,
} from '../annotations/appearances';
import { getPendingChanges } from '../getPendingChanges';
import { drawField } from './drawField';
import { addFallbackFont } from './fallbackFont';
import { mapWidgets } from './mapWidgets';
import { type Field } from './readForm';

type FieldChange = Change & {
  /** What the user is told when the field cannot be drawn. */
  error: string;
};

/** Makes a change in a field, then draws its places that are given with it. Nothing is changed if one of them cannot be drawn. */
export async function applyFieldChange(
  engine: Engine,
  field: Field,
  { error, pages, ...change }: FieldChange,
  stepId?: StepId,
): Promise<void> {
  const { document, pdfium } = engine;
  const changes = getPendingChanges(document);
  const isOriginal = !mapWidgets(engine, field, (annotation) =>
    hasOriginalAppearance(engine, annotation),
  ).includes(false);

  const undo = () => {
    change.undo();
    changes.fieldChangeCount--;

    if (isToggle(field)) {
      return;
    }
    if (isOriginal) {
      mapWidgets(engine, field, (annotation) =>
        restoreAppearance(engine, annotation),
      );
    } else {
      drawField(engine, field);
    }
  };
  let missingLetter = '';
  const redo = () => {
    change.redo();
    changes.fieldChangeCount++;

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
          : error,
      );
    }
  };
  const apply = () => document.journal.apply({ pages, redo, undo }, stepId);

  try {
    apply();
  } catch (reason) {
    if (!missingLetter) {
      throw reason;
    }
    await addFallbackFont(pdfium);
    apply();
  }
}

/** Its states are all drawn in the file. */
export function isToggle({ type }: Pick<Field, 'type'>): boolean {
  return type === 'checkbox' || type === 'radio';
}
