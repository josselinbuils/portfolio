import { getSelection } from '../../../store/documentActions';
import { type SheetState } from '../../../store/useSheetStore';
import { getReferences } from '../../../store/utils/formulaText';
import {
  createRange,
  findMerge,
  intersects,
  isSameRange,
} from '../../../store/utils/ranges';
import { REFERENCE_COLORS } from '../../../store/utils/referenceColors';
import { type Range } from '../../../types/Workbook';
import { COLORS } from './colors';
import { type Drag } from './drawGrid';
import { getRect, type GridView, type Pane, type Rect } from './view';

const MARGIN = 12;
const RADIUS = 7;

export function drawSelection(
  context: CanvasRenderingContext2D,
  { columns, rows, sheet }: GridView,
  pane: Pane,
  state: SheetState,
  drag: Drag,
): void {
  const { clipboard, editing } = state;
  const { active, ranges } = getSelection(state);
  const activeRange = findMerge(sheet.merges, active) ?? createRange(active);
  const isSelectionShown = !editing || editing.sheetId === sheet.id;

  if (isSelectionShown) {
    context.save();
    // The active cell keeps its color
    clipOut(activeRange);

    for (const range of ranges) {
      if (!isSameRange(range, activeRange)) {
        fill(range, COLORS.accentTint);
      }
    }
    context.restore();

    if (ranges.length > 1) {
      for (const range of ranges) {
        outline(range, COLORS.accent, 1);
      }
      outline(activeRange, COLORS.accent, 3);
    } else {
      outline(ranges[0], COLORS.accent, 3);
    }
  }
  // What was copied may have moved since
  if (
    clipboard?.sheet.id === sheet.id &&
    clipboard.workbook === state.history.present.workbook
  ) {
    outline(clipboard.range, COLORS.accent, 2, [5, 3]);
  }
  if (drag.fill) {
    outline(drag.fill, COLORS.accent, 1, [3, 2]);
  }
  if (editing) {
    getReferences(editing.text).forEach(({ range, sheetName }, index) => {
      const isHere =
        sheetName === undefined
          ? editing.sheetId === sheet.id
          : sheetName.toLowerCase() === sheet.name.toLowerCase();

      if (isHere) {
        const color = REFERENCE_COLORS[index % REFERENCE_COLORS.length];

        context.globalAlpha = 0.09;
        fill(range, color);
        context.globalAlpha = 1;
        outline(range, color, 2);
      }
    });
  }

  function clipOut(range: Range) {
    const { height, width, x, y } = getRangeRect(range);

    context.beginPath();
    context.rect(pane.rect.x, pane.rect.y, pane.rect.width, pane.rect.height);
    context.rect(x, y, width - 1, height - 1);
    context.clip('evenodd');
  }

  function fill(range: Range, color: string) {
    if (intersects(range, pane.range)) {
      const { height, width, x, y } = getRangeRect(range);

      context.fillStyle = color;
      context.fillRect(x, y, width - 1, height - 1);
    }
  }

  /** Cut around the pane, as the canvas is not precise with the sizes of whole columns. */
  function getRangeRect(range: Range): Rect {
    const { height, width, x, y } = getRect(columns, rows, range, pane.shift);
    const left = Math.max(x, pane.rect.x - MARGIN);
    const top = Math.max(y, pane.rect.y - MARGIN);

    return {
      height:
        Math.min(y + height, pane.rect.y + pane.rect.height + MARGIN) - top,
      width: Math.min(x + width, pane.rect.x + pane.rect.width + MARGIN) - left,
      x: left,
      y: top,
    };
  }

  function outline(
    range: Range,
    color: string,
    lineWidth: number,
    dash: number[] = [],
  ) {
    if (!intersects(range, expandRange(pane.range))) {
      return;
    }
    const { height, width, x, y } = getRangeRect(range);
    const inset = (lineWidth % 2) / 2;
    // The headers would hide a part of the line
    const left = range.left === 0 ? x + lineWidth / 2 : x - inset;
    const top = range.top === 0 ? y + lineWidth / 2 : y - inset;

    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.setLineDash(dash);
    context.beginPath();
    context.roundRect(
      left,
      top,
      x + width - 1 + inset - left,
      y + height - 1 + inset - top,
      Math.min(RADIUS, height / 2, width / 2),
    );
    context.stroke();
    context.setLineDash([]);
  }
}

/** With the cells around it, whose lines are partly over it. */
function expandRange({ bottom, left, right, top }: Range): Range {
  return { bottom: bottom + 1, left: left - 1, right: right + 1, top: top - 1 };
}
