import { type MutableRefObject } from 'preact/compat';
import { useRef } from 'preact/hooks';

import { followPointer } from '@/apps/shared/utils/followPointer';
import { MouseButton } from '@/platform/constants';
import { isMacOs } from '@/platform/utils/keys';

import { fillRange, isInSelection } from '../../../store/cellActions';
import { getActiveSheet, getSelection } from '../../../store/documentActions';
import {
  canPickReference,
  commitEditing,
  editActiveCell,
  pickReference,
} from '../../../store/editingActions';
import {
  getSelectedObject,
  openObject,
  placeObject,
  selectObject,
  updatePlace,
} from '../../../store/objectActions';
import {
  select,
  selectLines,
  selectRange,
} from '../../../store/selectionActions';
import {
  fitLines,
  getSelectedIndexes,
  type LineAxis,
  setLineSize,
} from '../../../store/sheetActions';
import { useSheetStore } from '../../../store/useSheetStore';
import {
  createRange,
  expandToMerges,
  isSamePosition,
  isSameRange,
  joinRanges,
  WHOLE_SHEET,
} from '../../../store/utils/ranges';
import {
  type Position,
  type Range,
  type SheetObject,
} from '../../../types/Workbook';
import { getTypingCaret } from '../../../utils/getTypingCaret';
import { type Drag } from '../helpers/drawGrid';
import { getHit } from '../helpers/getHit';
import {
  getObjectHit,
  moveObjectRect,
  type ObjectHit,
} from '../helpers/objectHandles';
import { getCellAt, type GridView } from '../helpers/view';

/** In pixels, for a press that moves an object instead of selecting it. */
const DRAG_THRESHOLD = 4;

type GridPointerOptions = {
  dragRef: MutableRefObject<Drag>;
  /** Gives the keys to the grid, with its keyboard on a phone. */
  focusInput: () => void;
  getView: () => GridView;
  /** When a finger taps a chart or a picture that is already selected. */
  onObjectTap: (event: PointerEvent, object: SheetObject) => void;
  /** Opens what the button of the active cell shows. */
  openPopup: () => void;
  requestDraw: () => void;
  /** Moves the grid while a drag is out of it. */
  scrollBy: (x: number, y: number) => void;
};

/** What the mouse and the fingers do on the cells and the headers. */
export function useGridPointer({
  dragRef,
  focusInput,
  getView,
  onObjectTap,
  openPopup,
  requestDraw,
  scrollBy,
}: GridPointerOptions) {
  const pointerTypeRef = useRef('mouse');

  function getPoint(
    { clientX, clientY }: Pick<MouseEvent, 'clientX' | 'clientY'>,
    element: Element,
  ) {
    const { left, top } = element.getBoundingClientRect();
    const { zoom } = getView();

    return { x: (clientX - left) / zoom, y: (clientY - top) / zoom };
  }

  function findObject(event: MouseEvent): ObjectHit | undefined {
    return getObjectHit(
      getView(),
      getPoint(event, event.currentTarget as Element),
      getSelectedObject(useSheetStore.getState()),
      pointerTypeRef.current === 'touch',
    );
  }

  /** Moves it, or resizes it from one of its handles. */
  function dragObject(event: PointerEvent, hit: ObjectHit) {
    const canvas = event.currentTarget as HTMLElement;
    const { object } = hit;
    const start = getPoint(event, canvas);
    const { frozenBottom, frozenRight, scrollLeft, scrollTop } = getView();
    let place: ReturnType<typeof placeObject> | undefined;

    drag(
      event,
      (_, point) => {
        const view = getView();
        const distance = {
          x:
            point.x -
            start.x +
            (start.x < frozenRight ? 0 : view.scrollLeft - scrollLeft),
          y:
            point.y -
            start.y +
            (start.y < frozenBottom ? 0 : view.scrollTop - scrollTop),
        };

        if (place || Math.hypot(distance.x, distance.y) >= DRAG_THRESHOLD) {
          place = placeObject(view, view.sheet, moveObjectRect(hit, distance));
          dragRef.current = { object: { ...object, ...place } };
          requestDraw();
        }
      },
      () => {
        dragRef.current = {};
        requestDraw();

        if (place) {
          updatePlace(object, place);
        } else if (hit.isSelected && event.pointerType === 'touch') {
          onObjectTap(event, object);
        }
      },
    );
  }

  function drag(
    event: PointerEvent,
    onMove: (position: Position, point: { x: number; y: number }) => void,
    onEnd?: () => void,
  ) {
    const canvas = event.currentTarget as HTMLElement;

    followPointer(
      event,
      (moveEvent) => {
        const point = getPoint(moveEvent, canvas);
        const view = getView();
        const x = getOverrun(point.x, view.frozenRight, view.width);
        const y = getOverrun(point.y, view.frozenBottom, view.height);
        const isScrolling = x !== 0 || y !== 0;

        if (isScrolling) {
          scrollBy(x, y);
        }
        onMove(
          getCellAt(
            isScrolling ? getView() : view,
            Math.min(point.x, view.width - 1),
            Math.min(point.y, view.height - 1),
          ),
          point,
        );
        return isScrolling;
      },
      onEnd,
    );
  }

  function pickCells(event: PointerEvent, anchor: Position) {
    const { merges } = getActiveSheet(useSheetStore.getState());

    const pick = (focus: Position) =>
      pickReference(expandToMerges(createRange(anchor, focus), merges), {
        anchor,
        caret: getTypingCaret(),
        focus,
      });

    pick(anchor);
    drag(event, pick);
  }

  function pickLines(event: PointerEvent, axis: LineAxis, index: number) {
    const pick = (position: Position) => {
      const start = Math.min(index, position[axis]);
      const end = Math.max(index, position[axis]);

      pickReference(
        axis === 'column'
          ? { ...WHOLE_SHEET, left: start, right: end }
          : { ...WHOLE_SHEET, bottom: end, top: start },
        { anchor: position, caret: getTypingCaret(), focus: position },
      );
    };

    pick({ column: index, row: index });
    drag(event, pick);
  }

  function resizeLine(
    event: PointerEvent,
    axis: LineAxis,
    index: number,
    end: number,
  ) {
    const canvas = event.currentTarget as HTMLElement;
    const key = axis === 'column' ? 'x' : 'y';
    const start = getPoint(event, canvas)[key];
    const view = getView();
    const size = Math.round(
      (axis === 'column' ? view.columns : view.rows).getSize(index),
    );
    let newSize = size;

    followPointer(
      event,
      (moveEvent) => {
        const move = getPoint(moveEvent, canvas)[key] - start;

        newSize = Math.max(Math.round(size + move), 0);
        dragRef.current = { resize: { axis, offset: end - size + newSize } };
        requestDraw();
        return false;
      },
      () => {
        dragRef.current = {};
        requestDraw();

        if (newSize !== size) {
          setLineSize(axis, getResizedLines(axis, index), newSize);
        }
      },
    );
  }

  function handlePointerDown(event: PointerEvent) {
    const { button, ctrlKey, metaKey, shiftKey } = event;
    const canvas = event.currentTarget as HTMLElement;
    const { x, y } = getPoint(event, canvas);
    const view = getView();
    const hit = getHit(view, x, y);
    const { area, boundary, button: cellButton, position } = hit;

    pointerTypeRef.current = event.pointerType;

    const objectHit = findObject(event);

    // A finger scrolls, unless it is only a tap or it moves the selected object
    if (event.pointerType === 'touch' || button === MouseButton.Middle) {
      if (objectHit?.isSelected && button === MouseButton.Left) {
        dragObject(event, objectHit);
      }
      return;
    }
    if (button === MouseButton.Left && canPickReference(getTypingCaret())) {
      if (area === 'cells') {
        pickCells(event, position);
      } else if (area !== 'corner') {
        pickLines(event, area, position[area]);
      }
      return;
    }
    // The buttons wait for the click, as a release out of a popup closes it
    if (
      (cellButton && !objectHit && button === MouseButton.Left) ||
      !commitEditing()
    ) {
      return;
    }
    focusInput();

    if (objectHit) {
      selectObject(objectHit.object.id);

      if (button === MouseButton.Left) {
        dragObject(event, objectHit);
      }
      return;
    }
    if (button === MouseButton.Right || (ctrlKey && isMacOs())) {
      // The menu is about the selection
      if (area === 'cells' && !isInSelection(position)) {
        select(position);
      } else if (
        area !== 'cells' &&
        area !== 'corner' &&
        !isLineSelected(area, position[area])
      ) {
        selectLines(area, position[area]);
      }
      return;
    }
    const options = { isAdding: ctrlKey || metaKey, isExtending: shiftKey };

    if (boundary) {
      resizeLine(event, boundary.axis, boundary.index, boundary.offset);
    } else if (area === 'corner') {
      selectRange(WHOLE_SHEET);
    } else if (area === 'cells') {
      select(position, options);
      drag(event, (focus) => {
        if (
          !isSamePosition(focus, getSelection(useSheetStore.getState()).focus)
        ) {
          select(focus, { isExtending: true });
        }
      });
    } else {
      selectLines(area, position[area], options);
      drag(event, (focus) => {
        if (
          focus[area] !== getSelection(useSheetStore.getState()).focus[area]
        ) {
          selectLines(area, focus[area], { isExtending: true });
        }
      });
    }
  }

  /** The mouse has already done all on its press, but for the buttons. */
  function handleClick(event: MouseEvent) {
    const { x, y } = getPoint(event, event.currentTarget as Element);
    const { area, button, position } = getHit(getView(), x, y);

    if (
      button &&
      !findObject(event) &&
      !canPickReference(getTypingCaret()) &&
      commitEditing()
    ) {
      select(button);
      openPopup();
      return;
    }
    if (pointerTypeRef.current !== 'touch') {
      return;
    }
    if (canPickReference(getTypingCaret())) {
      if (area === 'cells') {
        pickReference(createRange(position), {
          anchor: position,
          caret: getTypingCaret(),
          focus: position,
        });
      }
      return;
    }
    const { activeElement } = document;
    const { editing } = useSheetStore.getState();

    if (!commitEditing()) {
      return;
    }
    // Closes the keyboard of the phone
    if (
      activeElement instanceof HTMLInputElement ||
      (editing && activeElement instanceof HTMLElement)
    ) {
      activeElement.blur();
    }
    const objectHit = findObject(event);

    if (objectHit) {
      selectObject(objectHit.object.id);
      return;
    }
    if (area === 'corner') {
      selectRange(WHOLE_SHEET);
    } else if (area !== 'cells') {
      selectLines(area, position[area]);
    } else {
      const state = useSheetStore.getState();
      const { ranges } = getSelection(state);
      const cell = expandToMerges(
        createRange(position),
        getActiveSheet(state).merges,
      );
      const isTappedAgain =
        !editing && ranges.length === 1 && isSameRange(ranges[0], cell);

      if (isTappedAgain) {
        editActiveCell();
        focusInput();
      } else {
        select(position);
      }
    }
  }

  function handleDoubleClick(event: MouseEvent) {
    if (pointerTypeRef.current === 'touch') {
      return;
    }
    const { x, y } = getPoint(event, event.currentTarget as Element);
    const { area, boundary, button } = getHit(getView(), x, y);
    const objectHit = findObject(event);

    if (objectHit) {
      openObject(objectHit.object);
    } else if (boundary) {
      fitLines(boundary.axis, getResizedLines(boundary.axis, boundary.index));
    } else if (
      area === 'cells' &&
      !button &&
      !useSheetStore.getState().editing
    ) {
      editActiveCell();
      focusInput();
    }
  }

  /** Shows what a press would do. */
  function handlePointerMove(event: PointerEvent) {
    const canvas = event.currentTarget as HTMLElement;
    const { x, y } = getPoint(event, canvas);
    const { area, boundary, button } = getHit(getView(), x, y);

    if (event.buttons === 0) {
      const objectHit = findObject(event);

      canvas.style.cursor = objectHit
        ? getObjectCursor(objectHit)
        : boundary
          ? `${boundary.axis === 'column' ? 'col' : 'row'}-resize`
          : area === 'cells' && !button
            ? 'cell'
            : 'default';
    }
  }

  /** The mouse fills from the handle of the selection, and a finger extends it. */
  function handleFillStart(event: PointerEvent, canvas: HTMLElement) {
    const { ranges } = getSelection(useSheetStore.getState());
    const source = ranges[ranges.length - 1];

    if (event.button !== MouseButton.Left || !commitEditing()) {
      return;
    }
    if (event.pointerType === 'touch') {
      followPointer(event, (moveEvent) => {
        const { x, y } = getPoint(moveEvent, canvas);

        select(getCellAt(getView(), x, y), { isExtending: true });
        return false;
      });
      return;
    }
    let target = source;

    followPointer(
      event,
      (moveEvent) => {
        const { x, y } = getPoint(moveEvent, canvas);
        const view = getView();
        const scrollX = getOverrun(x, view.frozenRight, view.width);
        const scrollY = getOverrun(y, view.frozenBottom, view.height);

        if (scrollX !== 0 || scrollY !== 0) {
          scrollBy(scrollX, scrollY);
        }
        target = getFillTarget(source, getCellAt(getView(), x, y));
        dragRef.current = { fill: target };
        requestDraw();
        return scrollX !== 0 || scrollY !== 0;
      },
      () => {
        dragRef.current = {};
        requestDraw();
        fillRange(source, target);
      },
    );
  }

  /** The page does not scroll with a finger that moves the selected object. */
  function handleTouchStart(event: TouchEvent) {
    const [touch] = event.touches;
    const hit = getObjectHit(
      getView(),
      getPoint(touch, event.currentTarget as Element),
      getSelectedObject(useSheetStore.getState()),
      true,
    );

    if (hit?.isSelected && event.touches.length === 1) {
      event.preventDefault();
    }
  }

  return {
    handleClick,
    handleDoubleClick,
    handleFillStart,
    handlePointerDown,
    handlePointerMove,
    handleTouchStart,
  };
}

/** In one direction only, the one where the pointer is the farthest. */
function getFillTarget(source: Range, position: Position): Range {
  const columns = Math.max(
    source.left - position.column,
    position.column - source.right,
    0,
  );
  const rows = Math.max(
    source.top - position.row,
    position.row - source.bottom,
    0,
  );

  return joinRanges(
    source,
    createRange(
      rows >= columns
        ? {
            column: source.left,
            row: rows > 0 ? position.row : source.top,
          }
        : { column: position.column, row: source.top },
    ),
  );
}

function getObjectCursor({ handle }: ObjectHit): string {
  if (!handle) {
    return 'move';
  }
  return handle.x === 0
    ? 'ns-resize'
    : handle.y === 0
      ? 'ew-resize'
      : handle.x === handle.y
        ? 'nwse-resize'
        : 'nesw-resize';
}

/** How far a point is out of the cells that scroll, slowed down. */
function getOverrun(value: number, start: number, end: number): number {
  const overrun = value < start ? value - start : value > end ? value - end : 0;

  return Math.sign(overrun) * Math.min(Math.ceil(Math.abs(overrun) / 3), 60);
}

/** All the selected ones if the line is one of them. */
function getResizedLines(axis: LineAxis, index: number): number[] {
  return isLineSelected(axis, index) ? getSelectedIndexes(axis) : [index];
}

function isLineSelected(axis: LineAxis, index: number): boolean {
  return getSelection(useSheetStore.getState()).ranges.some((range) =>
    axis === 'column'
      ? range.bottom === WHOLE_SHEET.bottom &&
        range.top === 0 &&
        index >= range.left &&
        index <= range.right
      : range.right === WHOLE_SHEET.right &&
        range.left === 0 &&
        index >= range.top &&
        index <= range.bottom,
  );
}
