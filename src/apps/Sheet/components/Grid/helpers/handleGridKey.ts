import { clearSelection, fillSelection } from '../../../store/cellActions';
import { getActiveSheet, getSelection } from '../../../store/documentActions';
import { editActiveCell } from '../../../store/editingActions';
import { getGridSize } from '../../../store/getGridSize';
import {
  advance,
  getLastCell,
  moveSelection,
  select,
  selectAll,
  selectWholeLines,
} from '../../../store/selectionActions';
import { activateSheet } from '../../../store/sheetActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { ARROW_DIRECTIONS } from '../../../store/utils/arrowKeys';
import { isFilled } from '../../../store/utils/cells';

/** Handles the keys that do not type anything. Returns whether it is one of them. */
export function handleGridKey(
  event: KeyboardEvent,
  page: { columns: number; rows: number },
): boolean {
  const { altKey, ctrlKey, key, metaKey, shiftKey: isExtending } = event;
  const isCommand = ctrlKey || metaKey;
  const state = useSheetStore.getState();
  const { active, focus } = getSelection(state);
  const sheet = getActiveSheet(state);
  const from = isExtending ? focus : active;
  const direction = ARROW_DIRECTIONS[key];

  if (direction) {
    if (altKey) {
      return false;
    }
    moveSelection(direction, { isExtending, isJumping: isCommand });
    return true;
  }
  if (isCommand) {
    switch (key.toLowerCase()) {
      case ' ':
        selectWholeLines('column');
        return true;
      case 'a':
        selectAll();
        return true;
      case 'd':
        fillSelection('row');
        return true;
      case 'end':
        select(getLastCell(sheet), { isExtending });
        return true;
      case 'home':
        select(
          sheet.frozen.columns + sheet.frozen.rows > 0
            ? { column: sheet.frozen.columns, row: sheet.frozen.rows }
            : { column: 0, row: 0 },
          { isExtending },
        );
        return true;
      case 'pagedown':
        showNextSheet(1);
        return true;
      case 'pageup':
        showNextSheet(-1);
        return true;
      case 'r':
        // Reloads the page with Shift
        if (isExtending) {
          return false;
        }
        fillSelection('column');
        return true;
      default:
        return false;
    }
  }
  switch (key) {
    case ' ':
      if (!isExtending) {
        return false;
      }
      selectWholeLines('row');
      return true;
    case 'Backspace':
    case 'Delete':
      clearSelection();
      return true;
    case 'End':
      select(
        { column: getLastColumn(sheet, from.row), row: from.row },
        { isExtending },
      );
      return true;
    case 'Enter':
      advance('row', isExtending ? -1 : 1);
      return true;
    case 'Escape':
      useSheetStore.setState({ clipboard: undefined, message: undefined });
      return true;
    case 'F2':
      editActiveCell();
      return true;
    case 'Home':
      select({ column: 0, row: from.row }, { isExtending });
      return true;
    case 'PageDown':
    case 'PageUp': {
      const size = getGridSize(sheet);
      const step = key === 'PageDown' ? 1 : -1;

      select(
        altKey
          ? {
              column: bound(
                from.column + step * page.columns,
                Math.max(size.columns, from.column + 1),
              ),
              row: from.row,
            }
          : {
              column: from.column,
              row: bound(
                from.row + step * page.rows,
                Math.max(size.rows, from.row + 1),
              ),
            },
        { isExtending },
      );
      return true;
    }
    case 'Tab':
      advance('column', isExtending ? -1 : 1);
      return true;
    default:
      return false;
  }
}

function bound(index: number, count: number): number {
  return Math.min(Math.max(index, 0), count - 1);
}

function getLastColumn(
  { rows }: ReturnType<typeof getActiveSheet>,
  row: number,
): number {
  let lastColumn = 0;

  rows.get(row)?.cells.forEach((cell, column) => {
    if (isFilled(cell)) {
      lastColumn = Math.max(lastColumn, column);
    }
  });
  return lastColumn;
}

function showNextSheet(step: -1 | 1): void {
  const { history, sheetId } = useSheetStore.getState();
  const sheets = history.present.workbook.sheets.filter(
    ({ id, isHidden }) => !isHidden || id === sheetId,
  );
  const sheet = sheets.at(sheets.findIndex(({ id }) => id === sheetId) + step);

  if (sheet && (step > 0 || sheets[0].id !== sheetId)) {
    activateSheet(sheet.id);
  }
}
