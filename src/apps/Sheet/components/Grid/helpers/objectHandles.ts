import { type SheetObject } from '../../../types/Workbook';
import { COLORS } from './colors';
import {
  getObjectRect,
  getPanes,
  type GridView,
  type Pane,
  type Rect,
} from './view';

/** Sides that it moves: -1 for the start, 1 for the end and 0 for none. */
export type ObjectHandle = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

export type ObjectHit = {
  /** Missing when it is on the object itself. */
  handle?: ObjectHandle;
  isSelected: boolean;
  object: SheetObject;
  /** From the start of the sheet. */
  rect: Rect;
};

type Point = { x: number; y: number };

const HANDLES: readonly ObjectHandle[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];
const MIN_SIZE = 24;
const RADIUS = matchMedia('(pointer: coarse)').matches ? 7 : 5;

/** Frame of the selected object, with what resizes it. */
export function drawObjectHandles(
  context: CanvasRenderingContext2D,
  view: GridView,
  { shift }: Pane,
  object: SheetObject,
): void {
  const rect = getObjectRect(view, object, shift);

  context.strokeStyle = COLORS.accent;
  context.lineWidth = 2;
  context.strokeRect(rect.x, rect.y, rect.width, rect.height);

  for (const handle of HANDLES) {
    const { x, y } = getHandlePoint(rect, handle);

    context.beginPath();
    context.arc(x, y, RADIUS, 0, 2 * Math.PI);
    context.fillStyle = COLORS.accent;
    context.fill();
    context.strokeStyle = COLORS.sheet;
    context.stroke();
  }
}

/** The chart or the picture at a point, whose handles are larger for a finger. */
export function getObjectHit(
  view: GridView,
  { x, y }: Point,
  selectedObject: SheetObject | undefined,
  isTouch: boolean,
): ObjectHit | undefined {
  const pane = getPanes(view).find(({ rect }) => contains(rect, { x, y }));

  if (!pane) {
    return undefined;
  }
  const point = { x: x - pane.shift.x, y: y - pane.shift.y };

  if (selectedObject) {
    const rect = getObjectRect(view, selectedObject);
    const distance = RADIUS + (isTouch ? 12 : 3);
    const handle = HANDLES.find((item) => {
      const center = getHandlePoint(rect, item);

      return Math.hypot(center.x - point.x, center.y - point.y) <= distance;
    });

    if (handle || contains(rect, point)) {
      return { handle, isSelected: true, object: selectedObject, rect };
    }
  }
  const object = view.sheet.objects.findLast(
    (item) =>
      item.kind !== 'other' && contains(getObjectRect(view, item), point),
  );

  return (
    object && { isSelected: false, object, rect: getObjectRect(view, object) }
  );
}

/** Rectangle of an object once its handle, or itself, has moved by a distance. */
export function moveObjectRect(
  { handle, object, rect }: ObjectHit,
  { x, y }: Point,
): Rect {
  if (!handle) {
    return {
      ...rect,
      x: Math.max(rect.x + x, 0),
      y: Math.max(rect.y + y, 0),
    };
  }
  let width = Math.max(rect.width + handle.x * x, MIN_SIZE);
  let height = Math.max(rect.height + handle.y * y, MIN_SIZE);

  // The pictures are not distorted from their corners
  if (handle.x !== 0 && handle.y !== 0 && object.kind === 'picture') {
    const scale = Math.max(width / rect.width, height / rect.height);
    height = rect.height * scale;
    width = rect.width * scale;
  }
  const left = handle.x < 0 ? rect.x + rect.width - width : rect.x;
  const top = handle.y < 0 ? rect.y + rect.height - height : rect.y;

  return {
    height: height + Math.min(top, 0),
    width: width + Math.min(left, 0),
    x: Math.max(left, 0),
    y: Math.max(top, 0),
  };
}

function contains({ height, width, x, y }: Rect, point: Point): boolean {
  return (
    point.x >= x && point.x < x + width && point.y >= y && point.y < y + height
  );
}

function getHandlePoint(
  { height, width, x, y }: Rect,
  handle: ObjectHandle,
): Point {
  return {
    x: x + ((handle.x + 1) / 2) * width,
    y: y + ((handle.y + 1) / 2) * height,
  };
}
