import { COLUMNS_MAX, ROWS_MAX } from '../formulas/addresses';
import {
  type CellChange,
  forEachCell,
  getSheet,
  getStyleIndex,
  isFilled,
  setCells,
  updateSheet,
} from '../store/utils/cells';
import { intersects, isInRange } from '../store/utils/ranges';
import { createStyleList } from '../store/utils/styles';
import { type CellStyle } from '../types/CellStyle';
import { type PivotLine, type PivotTable } from '../types/PivotTable';
import { type Range, type Sheet, type Workbook } from '../types/Workbook';
import { getFilterHeight, getPivotRanges, type KnownPivot } from './areas';
import { createLayout, type PivotCell } from './createLayout';
import { addDateGroups } from './dateGroups';
import { followColumns } from './helpers/followColumns';
import { type OpenedSource } from './openSource';

/**
 * Writes the cells of a pivot table again. The ones that it had keep their style.
 * @throws when there is no room for them.
 */
export function drawPivot(
  workbook: Workbook,
  pivot: KnownPivot,
  source: OpenedSource,
): Workbook {
  const { definition: oldDefinition, sheetId } = pivot;
  const sheet = getSheet(workbook, sheetId);
  const { usesDates1904 } = workbook;
  const definition = followColumns(oldDefinition, source);
  const { cells, filters, lines } = createLayout(
    definition,
    addDateGroups(source, definition, usesDates1904),
    usesDates1904,
  );
  const filterCount = filters.length;
  const newPivot: PivotTable = {
    ...pivot,
    definition,
    filterCount,
    isChanged: true,
    isOutdated: false,
    lines,
    range: findPlace(workbook, sheet, pivot, {
      filterCount,
      height: cells.length,
      width: cells[0].length,
    }),
  };
  const { range } = newPivot;
  const { addStyle, styles } = createStyleList(workbook.styles);
  const createdStyles = new Map<string, number>();
  const oldRows = matchLines(pivot.lines.rows, lines.rows);
  const oldColumns = matchLines(pivot.lines.columns, lines.columns);
  const changes: CellChange[] = [];

  function getNewStyle({
    format = styles[0].format,
    indent,
    isRowLabel,
  }: PivotCell): number {
    const key = [format, indent, isRowLabel].join('|');
    let index = createdStyles.get(key);

    if (index === undefined) {
      const style: CellStyle = {
        ...styles[0],
        format,
        ...(isRowLabel && { horizontal: 'left' }),
        ...(indent && { indent }),
      };
      index = addStyle(style);
      createdStyles.set(key, index);
    }
    return index;
  }

  /** A label that was a text, such as the one of a whole filter, can become a date. */
  function getLabelStyle({ format }: PivotCell, styleIndex: number): number {
    return format !== undefined && styles[styleIndex].format === 'General'
      ? addStyle({ ...styles[styleIndex], format })
      : styleIndex;
  }

  function addCells(
    rows: readonly (readonly PivotCell[])[],
    top: number,
    getOldStyle: (row: number, column: number) => number | undefined,
  ): void {
    rows.forEach((row, rowIndex) =>
      row.forEach((cell, columnIndex) => {
        const oldStyle = getOldStyle(rowIndex, columnIndex);

        changes.push({
          cell: {
            styleIndex:
              oldStyle === undefined
                ? getNewStyle(cell)
                : cell.isRowLabel
                  ? getLabelStyle(cell, oldStyle)
                  : oldStyle,
            ...(cell.value !== undefined && { value: cell.value }),
          },
          position: { column: range.left + columnIndex, row: top + rowIndex },
        });
      }),
    );
  }

  for (const oldRange of getPivotRanges(pivot)) {
    forEachCell(sheet, oldRange, (_, position) =>
      changes.push({ cell: undefined, position }),
    );
  }
  addCells(cells, range.top, (row, column) => {
    const oldRow = oldRows[row];
    const oldColumn = oldColumns[column];

    return oldRow === undefined || oldColumn === undefined
      ? undefined
      : getStyleIndex(sheet, {
          column: pivot.range.left + oldColumn,
          row: pivot.range.top + oldRow,
        });
  });
  addCells(filters, range.top - getFilterHeight(filterCount), (row, column) => {
    const oldRow = oldDefinition.filters.findIndex(
      ({ name }) => name === definition.filters[row].name,
    );

    return oldRow === -1
      ? undefined
      : getStyleIndex(sheet, {
          column: range.left + column,
          row: pivot.range.top - getFilterHeight(pivot.filterCount) + oldRow,
        });
  });

  return {
    ...updateSheet(workbook, sheetId, () => setCells(sheet, changes)),
    pivots: workbook.pivots?.map((item) => (item === pivot ? newPivot : item)),
    styles,
  };
}

/** Where a pivot table goes: it stays in place, unless its filters need more rows above it. */
function findPlace(
  workbook: Workbook,
  sheet: Sheet,
  pivot: PivotTable,
  {
    filterCount,
    height,
    width,
  }: { filterCount: number; height: number; width: number },
): Range {
  const oldRanges = getPivotRanges(pivot);
  const { left, top } = pivot.range;
  const filterHeight = getFilterHeight(filterCount);
  const oldTop = top - getFilterHeight(pivot.filterCount);

  const isFree = (range: Range): boolean => {
    let hasRoom =
      range.top >= 0 &&
      range.right < COLUMNS_MAX &&
      range.bottom < ROWS_MAX &&
      !sheet.merges.some((merge) => intersects(merge, range)) &&
      ![...workbook.tables, ...(workbook.pivots ?? [])].some(
        (item) =>
          item !== pivot &&
          item.sheetId === sheet.id &&
          ('filterCount' in item ? getPivotRanges(item) : [item.range]).some(
            (other) => intersects(other, range),
          ),
      );

    forEachCell(sheet, range, (cell, position) => {
      hasRoom &&=
        !isFilled(cell) ||
        oldRanges.some((oldRange) => isInRange(oldRange, position));
    });
    return hasRoom;
  };

  for (const newTop of [top, oldTop + filterHeight]) {
    const range = {
      bottom: newTop + height - 1,
      left,
      right: left + width - 1,
      top: newTop,
    };

    if (getPivotRanges({ filterCount, range }).every(isFree)) {
      return range;
    }
  }
  throw new Error(
    'This pivot table has no room for its content, as the cells around it are filled.',
  );
}

/** Index of the old line that each new one looks like. */
function matchLines(
  oldLines: readonly PivotLine[],
  newLines: readonly PivotLine[],
): (number | undefined)[] {
  const getKey = ({ family, path }: PivotLine): string =>
    JSON.stringify([family, ...path]);
  const indexes = new Map<string, number>();

  oldLines.forEach((line, index) => {
    if (line.family !== '') {
      indexes.set(getKey(line), index);

      if (!indexes.has(line.family)) {
        indexes.set(line.family, index);
      }
    }
  });

  return newLines.map(
    (line) => indexes.get(getKey(line)) ?? indexes.get(line.family),
  );
}
