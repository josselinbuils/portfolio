import { getSelectedObject } from '../../../store/objectActions';
import { type SheetState } from '../../../store/useSheetStore';
import {
  type Range,
  type Sheet,
  type SheetObject,
} from '../../../types/Workbook';
import { drawFilterButtons } from './buttons';
import { COLORS } from './colors';
import { drawCells } from './drawCells';
import { drawHeaders } from './drawHeaders';
import { drawObjects } from './drawObjects';
import { drawSelection } from './drawSelection';
import { drawObjectHandles } from './objectHandles';
import { type RecalculationEffect } from './RecalculationEffect';
import { getPanes, type GridView, HEADER_HEIGHT } from './view';

/** What the pointer is changing. */
export type Drag = {
  /** Range that the fill handle covers. */
  fill?: Range;
  /** Chart or picture, where it would go. */
  object?: SheetObject;
  /** Where the line being resized would end. */
  resize?: { axis: 'column' | 'row'; offset: number };
};

export function drawGrid(
  canvas: HTMLCanvasElement,
  view: GridView,
  state: SheetState,
  drag: Drag,
  effect: RecalculationEffect,
  onImageLoad: () => void,
): void {
  const { bottom, headerWidth, height, line, pixel, right, width, zoom } = view;
  const context = canvas.getContext('2d', { alpha: false });
  const pixelHeight = Math.round(height / pixel);
  const pixelWidth = Math.round(width / pixel);

  if (!context) {
    return;
  }
  if (canvas.height !== pixelHeight || canvas.width !== pixelWidth) {
    canvas.height = pixelHeight;
    canvas.width = pixelWidth;
    canvas.style.height = `${height * zoom}px`;
    canvas.style.width = `${width * zoom}px`;
  }
  // Also forgets the areas left by a drawing that would have failed
  context.reset();
  context.scale(1 / pixel, 1 / pixel);
  context.textBaseline = 'alphabetic';
  context.fillStyle = COLORS.sheet;
  context.fillRect(0, 0, width, height);
  // The cells start on a whole pixel, as their sizes are whole ones
  context.translate(
    0,
    Math.round(HEADER_HEIGHT / pixel) * pixel - HEADER_HEIGHT,
  );

  const selectedObject = drag.object ?? getSelectedObject(state);
  const objectsView = drag.object
    ? { ...view, sheet: moveObject(view.sheet, drag.object) }
    : view;

  for (const pane of getPanes(view)) {
    const { rect } = pane;
    // The first cells also have a line on the side of the headers
    const left = rect.x === headerWidth ? line : 0;
    const top = rect.y === HEADER_HEIGHT ? line : 0;

    context.save();
    context.beginPath();
    context.rect(
      rect.x - left,
      rect.y - top,
      rect.width + left,
      rect.height + top,
    );
    context.clip();
    drawCells(context, view, pane, state, effect);
    drawFilterButtons(context, view, pane);

    if (!selectedObject) {
      drawSelection(context, view, pane, state, drag);
    }
    drawObjects(context, objectsView, pane, onImageLoad);

    if (selectedObject) {
      drawObjectHandles(context, objectsView, pane, selectedObject);
    }
    context.restore();
  }
  drawHeaders(context, view, state);

  context.fillStyle = COLORS.frozenLine;

  if (view.frozen.columns > 0) {
    context.fillRect(
      view.frozenRight - line,
      HEADER_HEIGHT,
      line,
      bottom - HEADER_HEIGHT,
    );
  }
  if (view.frozen.rows > 0) {
    context.fillRect(
      headerWidth,
      view.frozenBottom - line,
      right - headerWidth,
      line,
    );
  }
  if (drag.resize) {
    const { axis, offset } = drag.resize;

    context.fillStyle = COLORS.accent;

    if (axis === 'column') {
      context.fillRect(offset - 1, 0, 1, height);
    } else {
      context.fillRect(0, offset - 1, width, 1);
    }
  }
}

function moveObject(sheet: Sheet, object: SheetObject): Sheet {
  return {
    ...sheet,
    objects: sheet.objects.map((item) =>
      item.id === object.id ? object : item,
    ),
  };
}
