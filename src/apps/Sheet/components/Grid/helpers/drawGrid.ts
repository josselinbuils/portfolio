import { type SheetState } from '../../../store/useSheetStore';
import { type Range } from '../../../types/Workbook';
import { drawFilterButtons } from './buttons';
import { COLORS } from './colors';
import { drawCells } from './drawCells';
import { drawHeaders } from './drawHeaders';
import { drawObjects } from './drawObjects';
import { drawSelection } from './drawSelection';
import { type RecalculationEffect } from './RecalculationEffect';
import { getPanes, type GridView, HEADER_HEIGHT } from './view';

/** What the pointer is changing. */
export type Drag = {
  /** Range that the fill handle covers. */
  fill?: Range;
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
  const { height, line, pixel, width, zoom } = view;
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

  for (const pane of getPanes(view)) {
    const { rect } = pane;

    context.save();
    context.beginPath();
    context.rect(rect.x, rect.y, rect.width, rect.height);
    context.clip();
    drawCells(context, view, pane, state, effect);
    drawFilterButtons(context, view, pane);
    drawObjects(context, view, pane, onImageLoad);
    drawSelection(context, view, pane, state, drag);
    context.restore();
  }
  drawHeaders(context, view, state);

  context.fillStyle = COLORS.frozenLine;

  if (view.frozen.columns > 0) {
    context.fillRect(view.frozenRight - line, HEADER_HEIGHT, line, height);
  }
  if (view.frozen.rows > 0) {
    context.fillRect(view.headerWidth, view.frozenBottom - line, width, line);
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
