import { getActiveSheet } from '../../../store/documentActions';
import {
  getSelectedObject,
  openObject,
  placeObject,
  removeObject,
  selectObject,
  updatePlace,
} from '../../../store/objectActions';
import { type Direction } from '../../../store/selectionActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { ARROW_DIRECTIONS } from '../../../store/utils/arrowKeys';
import { type SheetObject } from '../../../types/Workbook';
import { moveObjectRect } from './objectHandles';
import { getObjectRect, type GridView } from './view';

/** In pixels. */
const STEP = 8;

/**
 * Handles the keys while a chart or a picture is selected, and the ones that select it.
 * Returns whether the grid has nothing to do with them.
 */
export function handleObjectKey(event: KeyboardEvent, view: GridView): boolean {
  const { altKey, code, ctrlKey, key, metaKey, shiftKey } = event;
  const isCommand = ctrlKey || metaKey;
  const object = getSelectedObject(useSheetStore.getState());

  if (!object) {
    if (!isCommand || !altKey || code !== 'Digit5' || !selectNext(1)) {
      return false;
    }
    event.preventDefault();
    return true;
  }
  const direction = ARROW_DIRECTIONS[key];

  if (direction) {
    move(view, object, direction, isCommand ? 1 : STEP, shiftKey);
  } else if (key === 'Backspace' || key === 'Delete') {
    removeObject(object);
  } else if (key === 'Enter' || key === 'F2') {
    openObject(object);
  } else if (key === 'Escape') {
    selectObject(undefined);
  } else if (key === 'Tab') {
    selectNext(shiftKey ? -1 : 1, object);
  } else if (key.length > 1 || (isCommand && !/^[adr]$/i.test(key))) {
    // The shortcuts of the app and of the browser
    return key !== 'F6' && !isCommand;
  }
  event.preventDefault();

  return true;
}

function move(
  view: GridView,
  object: SheetObject,
  { columns, rows }: Direction,
  step: number,
  isResizing: boolean,
): void {
  const rect = moveObjectRect(
    {
      handle: isResizing
        ? { x: columns === 0 ? 0 : 1, y: rows === 0 ? 0 : 1 }
        : undefined,
      isSelected: true,
      object,
      rect: getObjectRect(view, object),
    },
    { x: columns * step, y: rows * step },
  );

  updatePlace(object, placeObject(view, view.sheet, rect));
  selectObject(object.id, true);
}

/** Returns false if there is none. */
function selectNext(step: -1 | 1, current?: SheetObject): boolean {
  const objects = getActiveSheet(useSheetStore.getState()).objects.filter(
    ({ kind }) => kind !== 'other',
  );
  const index = current ? objects.indexOf(current) : -1;
  const next = objects.at((index + step) % objects.length);

  if (next) {
    selectObject(next.id, true);
  }
  return next !== undefined;
}
