import { getActiveSheet, getSelection } from '../../../store/documentActions';
import {
  cancelEditing,
  canPickReference,
  commitEditing,
  cycleTypedReference,
  pickReference,
  setEditing,
} from '../../../store/editingActions';
import {
  advance,
  type Direction,
  getJumpTarget,
  getNeighbour,
  moveSelection,
} from '../../../store/selectionActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { ARROW_DIRECTIONS } from '../../../store/utils/arrowKeys';
import { createRange, expandToMerges } from '../../../store/utils/ranges';

/**
 * Keys that end what is being typed or that pick a cell for a formula.
 * Returns whether something else than the text was done.
 */
export function handleEditingKey(
  event: KeyboardEvent,
  input: HTMLTextAreaElement,
  areArrowsFree: boolean,
): boolean {
  const { editing } = useSheetStore.getState();
  const { altKey, ctrlKey, key, metaKey, shiftKey } = event;
  const { selectionEnd, selectionStart, value } = input;
  const isCommand = ctrlKey || metaKey;
  const direction = ARROW_DIRECTIONS[key];

  if (!editing) {
    return false;
  }
  if (direction) {
    if (altKey || areArrowsFree || editing.areArrowsFree) {
      return false;
    }
    if (canPickReference(selectionStart)) {
      pickNext(direction, selectionStart, isCommand, shiftKey);
    } else if (commitEditing()) {
      moveSelection(direction, { isJumping: isCommand });
    }
    return true;
  }
  switch (key) {
    case 'Enter':
      if (altKey || isCommand) {
        setEditing({
          caret: selectionStart + 1,
          text: `${value.slice(0, selectionStart)}\n${value.slice(selectionEnd)}`,
        });
      } else if (commitEditing()) {
        advance('row', shiftKey ? -1 : 1);
      }
      return true;
    case 'Escape':
      cancelEditing();
      return true;
    case 'F2':
      setEditing({ areArrowsFree: !editing.areArrowsFree, pick: editing.pick });
      return true;
    case 'F4':
      cycleTypedReference(selectionStart);
      return true;
    case 'Tab':
      if (commitEditing()) {
        advance('column', shiftKey ? -1 : 1);
      }
      return true;
    default:
      return false;
  }
}

function pickNext(
  direction: Direction,
  caret: number,
  isJumping: boolean,
  isExtending: boolean,
): void {
  const state = useSheetStore.getState();
  const sheet = getActiveSheet(state);
  const pick = state.editing?.pick;
  const start = pick?.focus ?? getSelection(state).active;
  const focus = isJumping
    ? getJumpTarget(sheet, start, direction)
    : getNeighbour(sheet, start, direction);
  const anchor = isExtending && pick ? pick.anchor : focus;

  pickReference(expandToMerges(createRange(anchor, focus), sheet.merges), {
    anchor,
    caret,
    focus,
  });
}
