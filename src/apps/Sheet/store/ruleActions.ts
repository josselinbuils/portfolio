import { undo } from '@/apps/shared/utils/history';

import { updateValidationFormulas } from '../formulas/helpers/updateFormulas';
import { type ConditionalFormat } from '../types/ConditionalFormat';
import { type Validation } from '../types/Validation';
import { edit } from './documentActions';
import { placeRules } from './helpers/moveRules';
import { type SheetDocument, useSheetStore } from './useSheetStore';
import { updateSheet } from './utils/cells';

export type Edit = typeof edit;

/** Changes the conditional formats of the sheet. */
export function changeFormats(
  change: (
    formats: readonly ConditionalFormat[],
  ) => readonly ConditionalFormat[],
  editSheet: Edit = edit,
): boolean {
  return editSheet((workbook, { id }) =>
    updateSheet(workbook, id, (sheet) => ({
      ...sheet,
      conditionalFormats: change(sheet.conditionalFormats),
    })),
  );
}

/** Changes what can be typed in the cells of the sheet. */
export function changeValidations(
  change: (validations: readonly Validation[]) => readonly Validation[],
  editSheet: Edit = edit,
): boolean {
  return editSheet((workbook, { id }) =>
    updateSheet(workbook, id, (sheet) => ({
      ...sheet,
      validations: change(sheet.validations),
    })),
  );
}

/** Edits for a form that shows its result at once: they are undone together. */
export function createLiveEdit(): Edit {
  const { getState, setState } = useSheetStore;
  let lastDocument: SheetDocument | undefined;

  return (...parameters) => {
    const { history } = getState();

    if (history.present === lastDocument) {
      setState({ history: undo(history) });
    }
    const { present } = getState().history;
    const isDone = edit(...parameters);
    const newDocument = getState().history.present;
    lastDocument = newDocument === present ? undefined : newDocument;

    return isDone;
  };
}

/** Sets what can be typed in some cells, in place of what was said for them. */
export function placeValidation(
  validation: Validation,
  /** What it comes from. */
  previousOnes: readonly (undefined | Validation)[],
  editSheet: Edit,
): boolean {
  return changeValidations(
    (validations) => [
      ...validation.ranges.reduce<readonly Validation[]>(
        (others, range) =>
          placeRules(others, [], range, updateValidationFormulas),
        validations.filter((item) => !previousOnes.includes(item)),
      ),
      validation,
    ],
    editSheet,
  );
}
