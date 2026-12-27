import { getColumnName, quoteSheetName } from '../formulas/addresses';
import { getValue } from '../store/calculator';
import { getStyleIndex, getUsedRange } from '../store/utils/cells';
import { getReferenceText } from '../store/utils/formulaText';
import { isDateFormat } from '../store/utils/isDateFormat';
import { intersectRanges, joinRanges } from '../store/utils/ranges';
import {
  type CellValue,
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { findCells, findSheet } from './getReader';
import { type ChartKind, type SeriesFormulas } from './helpers/chartXml';
import { type Chart, type ChartSeries } from './types';

/** Cells that a chart shows, with the names of its series and its categories. */
export type ChartCells = {
  areas: readonly Area[];
  /** Whether each series is a column. */
  isInColumns: boolean;
};

type Area = { range: Range; sheet: Sheet };

/** A row or a column of the cells. */
type Line = {
  getPosition: (index: number) => Position;
  getValue: (index: number) => CellValue | undefined;
  sheet: Sheet;
};

/** Beyond, a line is easier to read. */
const COLUMNS_MAX = 40;
const SERIES_MAX = 255;
const YEARS = { max: 2100, min: 1900 };

/** Finds the names, the categories and the values among cells. */
export function createSeries(
  workbook: Workbook,
  { areas, isInColumns }: ChartCells,
  kind?: ChartKind,
): { kind: ChartKind; series: SeriesFormulas[] } {
  const [first, last] = getSpan(areas[0], isInColumns);
  const lines = areas.flatMap((area) => {
    const [start, end] = getSpan(area, isInColumns);

    if (start !== first || end !== last) {
      throw new Error(
        `The ranges of a chart need the same ${isInColumns ? 'rows' : 'columns'}.`,
      );
    }
    return getLines(area, isInColumns);
  });
  const [firstLine] = lines;
  const isFilledAt = (line: Line, index: number): boolean =>
    line.getValue(index) !== undefined;
  const isText = (value: CellValue | undefined): boolean =>
    typeof value === 'string';
  const hasEmptyCorner =
    lines.length > 1 && last > first && !isFilledAt(firstLine, first);
  const hasNames =
    last > first &&
    (hasEmptyCorner ||
      lines
        .slice(lines.length > 1 ? 1 : 0)
        .some((line) => isText(line.getValue(first))));
  const start = hasNames ? first + 1 : first;
  const firstValues = Array.from({ length: last - start + 1 }, (_, index) =>
    firstLine.getValue(start + index),
  ).filter((value) => value !== undefined);
  const hasDates = isDateFormat(
    workbook.styles[
      getStyleIndex(firstLine.sheet, firstLine.getPosition(start))
    ].format,
  );
  const numbers = firstValues.filter((value) => typeof value === 'number');
  const hasNumbers =
    numbers.length > 1 && numbers.length === firstValues.length;
  const isRegular =
    hasNumbers &&
    numbers.every(
      (value, index) => index === 0 || value === numbers[index - 1] + 1,
    );
  const isIncreasing =
    hasNumbers &&
    numbers.every((value, index) => index === 0 || value > numbers[index - 1]);
  const isLabelled =
    hasEmptyCorner ||
    hasDates ||
    !hasNumbers ||
    (isRegular &&
      (numbers[0] === 1 ||
        (numbers[0] >= YEARS.min && numbers[0] <= YEARS.max)));
  const newKind =
    kind ??
    (lines.length > 1 && !isLabelled && isIncreasing
      ? 'Scatter'
      : (lines.length > 1 && hasDates) || last - start >= COLUMNS_MAX
        ? 'Line'
        : 'Column');
  const hasCategories =
    lines.length > 1 && (isLabelled || newKind === 'Scatter');
  const valueLines = lines.slice(hasCategories ? 1 : 0);

  if (valueLines.length > SERIES_MAX) {
    throw new Error(`A chart has at most ${SERIES_MAX} series.`);
  }
  const getFormula = (line: Line, from: number, to: number): string =>
    getAbsoluteText(line.sheet, line.getPosition(from), line.getPosition(to));

  return {
    kind: newKind,
    series: valueLines.map((line) => ({
      ...(hasCategories && { categories: getFormula(firstLine, start, last) }),
      hasNumericCategories: hasNumbers,
      ...(hasNames && { name: getFormula(line, first, first) }),
      values: getFormula(line, start, last),
    })),
  };
}

/** As it is typed, with the names of the other sheets. */
export function getCellsText(
  { areas }: ChartCells,
  currentSheet: Sheet,
): string {
  return areas
    .map(({ range, sheet }) =>
      getReferenceText(
        range,
        sheet.id === currentSheet.id ? undefined : sheet.name,
      ),
    )
    .join(',');
}

/** Undefined if they are not in rows or columns that go together. */
export function getChartCells(
  workbook: Workbook,
  { groups }: Chart,
): ChartCells | undefined {
  const allSeries = groups.flatMap(({ series }) => series);
  const findArea = (
    reference: ChartSeries['values'],
  ): Area | null | undefined => {
    const cells =
      reference?.formula === undefined
        ? undefined
        : findCells(workbook, reference.formula);
    const { range, sheetName } = cells?.length === 1 ? cells[0] : {};
    const sheet = findSheet(workbook, sheetName);

    // Null if the chart does not have it, unlike cells that are not found
    return reference ? range && sheet && { range, sheet } : null;
  };
  const values = allSeries.map((series) => findArea(series.values));
  const names = allSeries.map(({ name }) => findArea(name));
  const categories = findArea(allSeries.at(0)?.categories);
  const firstRange = values.at(0)?.range;

  if (!firstRange) {
    return undefined;
  }
  const isInColumns =
    firstRange.left === firstRange.right &&
    (firstRange.top !== firstRange.bottom ||
      (names[0]?.range.bottom ?? firstRange.top - 1) < firstRange.top);
  const hasNames = names.every(
    (name, index) =>
      name &&
      isBefore(name.range, values[index]?.range ?? name.range, isInColumns),
  );
  const areas: Area[] = [];

  for (const [index, area] of [categories, ...values].entries()) {
    if (area === null && index === 0) {
      continue;
    }
    if (!area) {
      return undefined;
    }
    const { range, sheet } = area;
    const newRange = hasNames
      ? isInColumns
        ? { ...range, top: Math.max(range.top - 1, 0) }
        : { ...range, left: Math.max(range.left - 1, 0) }
      : range;
    const previous = areas.at(-1);

    if (
      previous?.sheet === sheet &&
      isBefore(previous.range, newRange, !isInColumns)
    ) {
      previous.range = joinRanges(previous.range, newRange);
    } else {
      areas.push({ range: newRange, sheet });
    }
  }
  return { areas, isInColumns };
}

/** The cells of a range that is typed or selected, up to the last filled ones. */
export function parseCells(
  workbook: Workbook,
  currentSheet: Sheet,
  text: string,
  isInColumns?: boolean,
): ChartCells {
  const areas = (findCells(workbook, text) ?? []).flatMap(
    ({ range, sheetName }) => {
      const sheet =
        sheetName === undefined ? currentSheet : findSheet(workbook, sheetName);
      const usedRange =
        range && sheet && intersectRanges(range, getUsedRange(sheet));

      return usedRange ? [{ range: usedRange, sheet }] : [];
    },
  );

  if (areas.length === 0) {
    throw new Error('A chart needs a range with values, such as A1:B10.');
  }
  const [{ bottom, left, right, top }] = areas.map(({ range }) => range);

  return {
    areas,
    isInColumns:
      bottom === top
        ? left === right
        : left === right || (isInColumns ?? bottom - top >= right - left),
  };
}

function getAbsoluteText(sheet: Sheet, from: Position, to: Position): string {
  const [start, end] = [from, to].map(
    ({ column, row }) => `$${getColumnName(column)}$${row + 1}`,
  );

  return `${quoteSheetName(sheet.name)}!${start}${start === end ? '' : `:${end}`}`;
}

function getLines(
  { range: { bottom, left, right, top }, sheet }: Area,
  isInColumns: boolean,
): Line[] {
  return Array.from(
    { length: isInColumns ? right - left + 1 : bottom - top + 1 },
    (_, rank) => {
      const getPosition = (index: number): Position =>
        isInColumns
          ? { column: left + rank, row: index }
          : { column: index, row: top + rank };

      return {
        getPosition,
        getValue: (index) => getValue(sheet.id, getPosition(index)),
        sheet,
      };
    },
  );
}

/** Along the series. */
function getSpan(
  { range: { bottom, left, right, top } }: Area,
  isInColumns: boolean,
): [number, number] {
  return isInColumns ? [top, bottom] : [left, right];
}

/** Whether a range is just over another one, or just at its left, with the same size. */
function isBefore(range: Range, other: Range, isOver: boolean): boolean {
  return isOver
    ? range.bottom + 1 === other.top &&
        range.left === other.left &&
        range.right === other.right
    : range.right + 1 === other.left &&
        range.top === other.top &&
        range.bottom === other.bottom;
}
