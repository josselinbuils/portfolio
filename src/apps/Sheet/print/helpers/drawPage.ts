import { COLORS } from '../../components/Grid/helpers/colors';
import { drawCells } from '../../components/Grid/helpers/drawCells';
import { drawObjects } from '../../components/Grid/helpers/drawObjects';
import { type GridView, type Rect } from '../../components/Grid/helpers/view';
import { type Axis } from '../../store/utils/axis';
import { type PrintSettings } from '../../types/PrintSettings';
import {
  getLength,
  getPageTitles,
  type Lines,
  type PrintLayout,
  type PrintPage,
} from './createLayout';
import { reduceGrays } from './reduceGrays';

/** Half of the thickest border, which goes over the cells around. */
const BORDER_ROOM = 2;
/** What the browsers accept, on phones too. */
const PIXELS_MAX = 16_000_000;
/** 288 dpi. */
const RATIO_MAX = 3;

/** Draws the cells of a page, and tells where they are on the paper. */
export function drawPage(
  canvas: HTMLCanvasElement,
  view: GridView,
  { area, scale, titles }: PrintLayout,
  page: PrintPage,
  isCentered: PrintSettings['isCentered'],
): Rect {
  const context = canvas.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  });

  if (!context) {
    throw new Error('This browser cannot draw the pages.');
  }
  const columnParts = placeLines(
    view.columns,
    page.columns,
    titles.columns,
    isCentered.horizontally ? area.width / scale : 0,
  );
  const rowParts = placeLines(
    view.rows,
    page.rows,
    titles.rows,
    isCentered.vertically ? area.height / scale : 0,
  );
  const left = columnParts[0].start - BORDER_ROOM;
  const top = rowParts[0].start - BORDER_ROOM;
  const height = (getEnd(rowParts) + BORDER_ROOM - top) * scale;
  const width = (getEnd(columnParts) + BORDER_ROOM - left) * scale;
  const ratio = Math.min(RATIO_MAX, Math.sqrt(PIXELS_MAX / (width * height)));

  canvas.height = Math.ceil(height * ratio);
  canvas.width = Math.ceil(width * ratio);
  context.fillStyle = COLORS.sheet;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(ratio * scale, ratio * scale);
  context.translate(-left, -top);

  for (const row of rowParts) {
    for (const column of columnParts) {
      const rect = {
        height: row.length,
        width: column.length,
        x: column.start,
        y: row.start,
      };
      const pane = {
        range: {
          bottom: row.last,
          left: column.first,
          right: column.last,
          top: row.first,
        },
        rect,
        shift: { x: column.shift, y: row.shift },
      };

      context.save();
      context.beginPath();
      context.rect(
        rect.x - BORDER_ROOM,
        rect.y - BORDER_ROOM,
        rect.width + 2 * BORDER_ROOM,
        rect.height + 2 * BORDER_ROOM,
      );
      context.clip();
      drawCells(context, view, pane);
      drawObjects(context, view, pane, () => {});
      context.restore();
    }
  }
  // The pictures need all their shades
  if (view.sheet.objects.length === 0) {
    reduceGrays(context);
  }
  return {
    height: canvas.height / ratio,
    width: canvas.width / ratio,
    x: area.x + left * scale,
    y: area.y + top * scale,
  };
}

function getEnd(parts: readonly { length: number; start: number }[]): number {
  const { length, start } = parts[parts.length - 1];

  return start + length;
}

/** The titles then the lines of a page, in the middle of a room if it is larger than them. */
function placeLines(
  axis: Axis,
  lines: Lines,
  titles: Lines | undefined,
  room: number,
): (Lines & { length: number; shift: number; start: number })[] {
  const parts = [getPageTitles(lines, titles), lines].filter(
    (part) => part !== undefined,
  );
  const length = parts.reduce((sum, part) => sum + getLength(axis, part), 0);
  let start = Math.max((room - length) / 2, 0);

  return parts.map((part) => {
    const partStart = start;
    const partLength = getLength(axis, part);

    start += partLength;

    return {
      ...part,
      length: partLength,
      shift: partStart - axis.getOffset(part.first),
      start: partStart,
    };
  });
}
