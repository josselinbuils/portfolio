import { COLORS } from '../../components/Grid/helpers/colors';
import { getObjectRect } from '../../components/Grid/helpers/view';
import { getValue } from '../../store/calculator';
import { type Geometry, getContentWidth } from '../../store/geometry';
import { getShownRange } from '../../store/getShownRange';
import { type Axis } from '../../store/utils/axis';
import { getStyleIndex, isFilled } from '../../store/utils/cells';
import { getReferences } from '../../store/utils/formulaText';
import {
  createRange,
  intersectRanges,
  isWholeColumns,
  isWholeRows,
  joinRanges,
} from '../../store/utils/ranges';
import { CELL_PADDING } from '../../store/utils/text';
import {
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { type Titles } from './createLayout';

const FIRST_CELL = createRange({ column: 0, row: 0 });

/** Ranges of a sheet to print, each one on its own pages, and what is repeated on them. */
export function getPrintArea(
  workbook: Workbook,
  sheet: Sheet,
  geometry: Geometry,
  selectedRanges?: readonly Range[],
): { ranges: Range[]; titles: Titles } {
  const content = getContentRange(workbook, sheet, geometry);
  const area = selectedRanges ?? getNamedRanges(workbook, sheet, 'Print_Area');
  const titles = getNamedRanges(workbook, sheet, 'Print_Titles');
  const columns = titles.find(isWholeColumns);
  const rows = titles.find(isWholeRows);
  const { frozen } = sheet;

  return {
    ranges:
      area.length === 0
        ? content
          ? [content]
          : []
        : area.flatMap((range) =>
            isWholeColumns(range) || isWholeRows(range)
              ? ((content && intersectRanges(range, content)) ?? [])
              : range,
          ),
    titles:
      titles.length > 0 || selectedRanges
        ? {
            ...(columns && {
              columns: { first: columns.left, last: columns.right },
            }),
            ...(rows && { rows: { first: rows.top, last: rows.bottom } }),
          }
        : {
            ...(frozen.columns > 0 && {
              columns: { first: 0, last: frozen.columns - 1 },
            }),
            ...(frozen.rows > 0 && {
              rows: { first: 0, last: frozen.rows - 1 },
            }),
          },
  };
}

/** From the first cell to the last thing that can be seen, undefined if the sheet is empty. */
function getContentRange(
  workbook: Workbook,
  sheet: Sheet,
  { columns, rows }: Geometry,
): Range | undefined {
  const ends = sheet.objects.map((object) => {
    const { height, width, x, y } = getObjectRect(
      { columns, rows, sheet },
      object,
    );

    return createRange({
      column: columns.getIndex(x + width - 1),
      row: rows.getIndex(y + height - 1),
    });
  });

  for (const [row, { cells }] of sheet.rows) {
    let lastText = -1;

    for (const [column, cell] of cells) {
      const { borderBottom, borderLeft, borderRight, borderTop, fill } =
        workbook.styles[cell.styleIndex];

      if (isFilled(cell)) {
        lastText = Math.max(lastText, column);
      }
      if (
        borderBottom ||
        borderLeft ||
        borderRight ||
        borderTop ||
        (fill !== undefined && fill !== COLORS.sheet)
      ) {
        ends.push(createRange({ column, row }));
      }
    }
    if (lastText >= 0) {
      ends.push(
        createRange({
          column: getTextEnd(workbook, sheet, columns, {
            column: lastText,
            row,
          }),
          row,
        }),
      );
    }
  }
  return ends.length === 0
    ? undefined
    : [getShownRange(sheet), ...ends].reduce(joinRanges, FIRST_CELL);
}

/** Of a name that Excel gives, which belongs to a sheet. */
function getNamedRanges(
  { names }: Workbook,
  sheet: Sheet,
  name: string,
): Range[] {
  const formula = names.find(
    (item) => item.sheetId === sheet.id && item.name === `_xlnm.${name}`,
  )?.formula;

  return getReferences(`=${formula ?? ''}`).map(({ range }) => range);
}

/** Last column that a text covers, as it goes over the empty cells beside its own one. */
function getTextEnd(
  workbook: Workbook,
  sheet: Sheet,
  columns: Axis,
  position: Position,
): number {
  const { column } = position;
  const { horizontal, isWrapped, rotation } =
    workbook.styles[getStyleIndex(sheet, position)];

  return isWrapped ||
    rotation ||
    horizontal === 'right' ||
    typeof getValue(sheet.id, position) !== 'string'
    ? column
    : Math.max(
        column,
        columns.getIndex(
          columns.getOffset(column) +
            getContentWidth(workbook, sheet, position) -
            2 * CELL_PADDING,
        ),
      );
}
