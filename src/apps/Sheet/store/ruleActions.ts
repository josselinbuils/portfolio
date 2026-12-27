import { undo } from '@/apps/shared/utils/history';

import { type ConditionalFormat } from '../types/ConditionalFormat';
import { edit } from './documentActions';
import { type SheetDocument, useSheetStore } from './useSheetStore';
import { updateSheet } from './utils/cells';

type Edit = typeof edit;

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
