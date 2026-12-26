import { type CellStyle } from '../../types/CellStyle';
import {
  type Cell,
  type Column,
  type Range,
  type Row,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { getStyleIndex, updateSheet } from './cells';
import { isWholeColumns, isWholeRows } from './ranges';

/** Sides of a range that a cell touches. */
export type Sides = {
  isBottom: boolean;
  isLeft: boolean;
  isRight: boolean;
  isTop: boolean;
};

type GetStyleIndex = (
  styleIndex: number,
  row: number | undefined,
  column: number | undefined,
) => number;

/** Reuses the styles that already exist. */
export function createStyleList(initialStyles: readonly CellStyle[]): {
  addStyle: (style: CellStyle) => number;
  styles: CellStyle[];
} {
  const indexes = new Map(
    initialStyles.map((style, index) => [getStyleKey(style), index]),
  );
  const styles = [...initialStyles];

  return {
    addStyle: (style) => {
      const key = getStyleKey(style);
      let index = indexes.get(key);

      if (index === undefined) {
        index = styles.push(style) - 1;
        indexes.set(key, index);
      }
      return index;
    },
    styles,
  };
}

/** Changes the style of ranges, the one of the rows or columns if they are whole. */
export function restyle(
  workbook: Workbook,
  sheetId: string,
  ranges: readonly Range[],
  change: (style: CellStyle, sides: Sides) => CellStyle,
): Workbook {
  const { addStyle, styles } = createStyleList(workbook.styles);
  const newWorkbook = updateSheet(workbook, sheetId, (sheet) =>
    ranges.reduce((result, range) => {
      const newIndexes = new Map<string, number>();

      return restyleRange(result, range, (styleIndex, row, column) => {
        const sides = {
          isBottom: row === range.bottom,
          isLeft: column === range.left,
          isRight: column === range.right,
          isTop: row === range.top,
        };
        const key = [styleIndex, ...Object.values(sides).map(Number)].join();
        let newIndex = newIndexes.get(key);

        if (newIndex === undefined) {
          newIndex = addStyle(change(styles[styleIndex], sides));
          newIndexes.set(key, newIndex);
        }
        return newIndex;
      });
    }, sheet),
  );

  return { ...newWorkbook, styles };
}

function* getIndexes(first: number, last: number): Generator<number> {
  for (let index = first; index <= last; index++) {
    yield index;
  }
}

function getStyledColumns({ columns }: Sheet): number[] {
  return [...columns]
    .filter(([, { styleIndex }]) => styleIndex !== undefined)
    .map(([index]) => index);
}

function getStyleKey(style: CellStyle): string {
  return JSON.stringify(
    Object.entries<unknown>(style)
      .filter(([, value]) => value !== undefined && value !== false)
      .toSorted(([name], [otherName]) => (name < otherName ? -1 : 1)),
  );
}

function restyleColumns(
  sheet: Sheet,
  range: Range,
  getIndex: GetStyleIndex,
): Sheet {
  const columns = new Map<number, Column>(sheet.columns);
  const rows = new Map<number, Row>();

  for (let column = range.left; column <= range.right; column++) {
    columns.set(column, {
      ...columns.get(column),
      styleIndex: getIndex(
        columns.get(column)?.styleIndex ?? 0,
        undefined,
        column,
      ),
    });
  }
  for (const [index, row] of sheet.rows) {
    const cells = new Map<number, Cell>(row.cells);

    for (const [column, cell] of row.cells) {
      if (column >= range.left && column <= range.right) {
        cells.set(column, {
          ...cell,
          styleIndex: getIndex(cell.styleIndex, index, column),
        });
      }
    }
    if (row.styleIndex === undefined) {
      rows.set(index, { ...row, cells });
    } else if (isWholeRows(range)) {
      const styleIndex = getIndex(row.styleIndex, index, undefined);
      rows.set(index, { ...row, cells, styleIndex });
    } else {
      // The style of the row wins over the one of the column
      for (let column = range.left; column <= range.right; column++) {
        if (!cells.has(column)) {
          const styleIndex = getIndex(row.styleIndex, index, column);
          cells.set(column, { styleIndex });
        }
      }
      rows.set(index, { ...row, cells });
    }
  }
  return { ...sheet, columns, rows };
}

function restyleRange(
  sheet: Sheet,
  range: Range,
  getIndex: GetStyleIndex,
): Sheet {
  if (isWholeColumns(range)) {
    return restyleColumns(sheet, range, getIndex);
  }
  const areRows = isWholeRows(range);
  const rows = new Map(sheet.rows);

  for (let index = range.top; index <= range.bottom; index++) {
    const row = sheet.rows.get(index);
    const cells = new Map<number, Cell>(row?.cells);
    const columns = areRows
      ? new Set([
          ...cells.keys(),
          ...(row?.styleIndex === undefined ? getStyledColumns(sheet) : []),
        ])
      : getIndexes(range.left, range.right);

    for (const column of columns) {
      const styleIndex = getStyleIndex(sheet, { column, row: index });

      cells.set(column, {
        ...cells.get(column),
        styleIndex: getIndex(styleIndex, index, column),
      });
    }
    rows.set(index, {
      ...row,
      cells,
      ...(areRows && {
        styleIndex: getIndex(row?.styleIndex ?? 0, index, undefined),
      }),
    });
  }
  return { ...sheet, rows };
}
