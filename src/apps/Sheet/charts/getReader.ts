import { formatValue } from '../formats/formatValue';
import { type Token, tokenizeFormula } from '../formulas/tokenizeFormula';
import { getDisplay } from '../store/getDisplay';
import { getStyleIndex, getUsedRange } from '../store/utils/cells';
import { type Position, type Sheet, type Workbook } from '../types/Workbook';
import { type Chart, type ChartReference } from './types';

export type ChartData = {
  /** Number format of the first value. */
  format: string;
  items: readonly ChartItem[];
};

export type ChartItem = {
  /** Text or boolean, which counts as 0 among numbers unlike an empty cell or an error. */
  isText?: boolean;
  /** Text of each cell when there are several ones, from the widest level. */
  levels?: readonly string[];
  text: string;
  /** Only for a number. */
  value?: number;
};

export type ChartReader = (reference: ChartReference | undefined) => ChartData;

/** Empty cells that are read after the last filled ones. */
const EMPTY_CELLS_MAX = 1000;
/** Of the names that mention other ones, maybe themselves. */
const NAMES_DEPTH_MAX = 5;
const NO_DATA: ChartData = { format: 'General', items: [] };

const readers = new WeakMap<Chart, { read: ChartReader; workbook: Workbook }>();

/** The cells of a formula, undefined if it is not only made of references. */
export function findCells(
  workbook: Workbook,
  formula: string,
  depth = 0,
): Pick<Token, 'range' | 'sheetName'>[] | undefined {
  const cells: Pick<Token, 'range' | 'sheetName'>[] = [];

  for (const { range, sheetName, text, type } of tokenizeFormula(formula)) {
    if (type === 'reference' && range) {
      cells.push({ range, sheetName });
    } else if (type === 'name') {
      const name = text.slice(text.lastIndexOf('!') + 1).toLowerCase();
      const definition = workbook.names.find(
        (item) => item.name.toLowerCase() === name,
      )?.formula;
      const namedCells =
        definition === undefined || depth > NAMES_DEPTH_MAX
          ? undefined
          : findCells(workbook, definition, depth + 1);

      if (!namedCells) {
        return undefined;
      }
      cells.push(...namedCells);
    } else if (type !== 'separator' && !'()'.includes(text)) {
      return undefined;
    }
  }
  return cells;
}

/** Its name ignores the case. */
export function findSheet(
  { sheets }: Workbook,
  name: string | undefined,
): Sheet | undefined {
  return sheets.find(
    (sheet) => sheet.name.toLowerCase() === name?.toLowerCase(),
  );
}

/** Gives the current content of the cells that a chart shows. */
export function getReader(chart: Chart, workbook: Workbook): ChartReader {
  const lastReader = readers.get(chart);

  if (lastReader?.workbook === workbook) {
    return lastReader.read;
  }
  const results = new Map<ChartReference, ChartData>();

  const read: ChartReader = (reference) => {
    if (!reference) {
      return NO_DATA;
    }
    let data = results.get(reference);

    if (!data) {
      data =
        readCells(workbook, reference, chart.hasHiddenCells) ??
        readCache(workbook, reference);
      results.set(reference, data);
    }
    return data;
  };

  readers.set(chart, { read, workbook });

  return read;
}

function getIndexes(first: number, last: number): number[] {
  return Array.from(
    { length: Math.max(last - first + 1, 0) },
    (_, index) => first + index,
  );
}

function readCache(
  { usesDates1904 }: Workbook,
  { cache, format = 'General', levels }: ChartReference,
): ChartData {
  return {
    format,
    items: cache.map((content, index) =>
      typeof content === 'number'
        ? {
            text: formatValue(content, format, { usesDates1904 }).text,
            value: content,
          }
        : {
            isText: content !== undefined,
            levels: levels?.[index],
            text: content ?? '',
          },
    ),
  };
}

function readCells(
  workbook: Workbook,
  { formula, isInColumns }: ChartReference,
  hasHiddenCells: boolean,
): ChartData | undefined {
  const cells = formula === undefined ? [] : findCells(workbook, formula);

  if (!cells || cells.length === 0) {
    return undefined;
  }
  let format: string | undefined;
  const items: ChartItem[] = [];

  for (const { range, sheetName } of cells) {
    const sheet = findSheet(workbook, sheetName);

    if (!range || !sheet) {
      return undefined;
    }
    const used = getUsedRange(sheet);
    const bottom = Math.min(range.bottom, used.bottom + EMPTY_CELLS_MAX);
    const right = Math.min(range.right, used.right + EMPTY_CELLS_MAX);
    const isRow = isInColumns ?? right - range.left > bottom - range.top;
    const lines = isRow
      ? getIndexes(range.left, right)
      : getIndexes(range.top, bottom);
    const isHidden = (index: number): boolean =>
      !hasHiddenCells &&
      (isRow ? sheet.columns : sheet.rows).get(index)?.isHidden === true;

    for (const line of lines) {
      if (isHidden(line)) {
        continue;
      }
      // Several cells are the levels of a label
      const positions: Position[] = isRow
        ? getIndexes(range.top, bottom).map((row) => ({ column: line, row }))
        : getIndexes(range.left, right).map((column) => ({
            column,
            row: line,
          }));
      const displays = positions.map((position) =>
        getDisplay(workbook, sheet, position),
      );
      const { value } = displays[0] ?? {};

      if (format === undefined && typeof value === 'number') {
        format = workbook.styles[getStyleIndex(sheet, positions[0])].format;
      }
      items.push({
        text: displays
          .map(({ text }) => text)
          .filter(Boolean)
          .join(' '),
        ...(['boolean', 'string'].includes(typeof value) && { isText: true }),
        ...(displays.length > 1 && {
          levels: displays.map(({ text }) => text),
        }),
        ...(displays.length === 1 && typeof value === 'number' && { value }),
      });
    }
  }
  return { format: format ?? 'General', items };
}
