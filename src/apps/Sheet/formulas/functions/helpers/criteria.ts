import { type Evaluator } from '../../helpers/Evaluator';
import {
  type Area,
  compare,
  fail,
  getRank,
  isError,
  isPlainNumber,
  parseNumber,
  type Scalar,
  type Value,
} from '../../helpers/values';
import { getArea } from '../define';
import { createMatcher, hasWildcard } from './wildcards';

type Criterion = {
  /** Text that stands for the value, such as 3/4, which meets the criterion too. */
  equalText?: string;
  /** Only value that meets the criterion, if it can be found with an index. */
  equalValue?: boolean | number | string;
  isMet: (value: Scalar) => boolean;
};

const CRITERION = /^(<>|<=|>=|<|=|>)?([\s\S]*)$/;
const ERROR = /^#[\w/]+[!?]?$/;

/**
 * Calls back for the cells that meet all the criteria, given as a range then its criterion, and so on.
 * The place of a cell is counted from the start of the ranges.
 * @returns the number of these cells, with the empty ones after the used rows and columns.
 */
export function forEachMatch(
  values: readonly Value[],
  evaluator: Evaluator,
  callback?: (row: number, column: number) => void,
): number {
  const conditions = Array.from(
    { length: Math.floor(values.length / 2) },
    (_, index) => ({
      area: getArea(values[2 * index]),
      criterion: parseCriterion(
        values[2 * index + 1] as Scalar,
        evaluator.usesDates1904,
      ),
    }),
  );
  const [{ area: firstArea }] = conditions;
  const columnCount = firstArea.right - firstArea.left + 1;
  const rowCount = firstArea.bottom - firstArea.top + 1;

  if (
    conditions.some(
      ({ area: { bottom, left, right, top } }) =>
        bottom - top + 1 !== rowCount || right - left + 1 !== columnCount,
    )
  ) {
    fail('#VALUE!');
  }
  const usedColumnCount = Math.min(
    columnCount,
    Math.max(
      0,
      ...conditions.map(
        ({ area }) => area.sheet.getUsedColumnCount() - area.left,
      ),
    ),
  );
  const usedRowCount = Math.min(
    rowCount,
    Math.max(
      0,
      ...conditions.map(({ area }) => area.sheet.getUsedRowCount() - area.top),
    ),
  );
  let count = 0;

  function visit(row: number, column: number, skippedIndex = -1) {
    if (
      conditions.every(
        ({ area, criterion }, index) =>
          index === skippedIndex ||
          criterion.isMet(
            area.sheet.read(area.top + row, area.left + column, area),
          ),
      )
    ) {
      count++;
      callback?.(row, column);
    }
  }

  const indexedCondition =
    columnCount === 1
      ? conditions.findIndex(
          ({ criterion }) => criterion.equalValue !== undefined,
        )
      : -1;

  if (indexedCondition >= 0) {
    const { area, criterion } = conditions[indexedCondition];
    getEqualRows(area, criterion).forEach((row) =>
      visit(row, 0, indexedCondition),
    );
    return count;
  }
  for (let row = 0; row < usedRowCount; row++) {
    for (let column = 0; column < usedColumnCount; column++) {
      visit(row, column);
    }
  }
  return conditions.every(({ criterion }) => criterion.isMet(undefined))
    ? count + rowCount * columnCount - usedRowCount * usedColumnCount
    : count;
}

/** Such as >=10, <>a* or 3/4. */
export function parseCriterion(
  value: Scalar,
  usesDates1904: boolean,
): Criterion {
  if (typeof value !== 'string') {
    return isError(value)
      ? {
          isMet: (item) => isError(item) && item.error === value.error,
        }
      : createEqualCriterion(value ?? 0);
  }
  const [, operator = '=', text] = CRITERION.exec(value) ?? [];
  const isEqual = operator === '=';

  if (isEqual || operator === '<>') {
    const { equalValue, isMet } = parseEqualCriterion(
      text,
      value === text,
      usesDates1904,
    );

    return isEqual ? { equalValue, isMet } : { isMet: (item) => !isMet(item) };
  }
  const limit = parseNumber(text, usesDates1904) ?? parseBoolean(text) ?? text;

  return {
    isMet: (item) => {
      if (item === undefined || getRank(item) !== getRank(limit)) {
        return false;
      }
      const order = compare(item, limit);

      switch (operator) {
        case '<':
          return order < 0;
        case '<=':
          return order <= 0;
        case '>':
          return order > 0;
        default:
          return order >= 0;
      }
    },
  };
}

function createEqualCriterion(
  equalValue: boolean | number | string,
  equalText?: string,
): Criterion {
  return {
    equalText,
    equalValue,
    isMet: (item) =>
      item !== undefined &&
      ((typeof item === 'string' &&
        item.toLowerCase() === equalText?.toLowerCase()) ||
        (typeof equalValue === 'number' &&
        typeof item === 'string' &&
        isPlainNumber(item)
          ? Number(item) === equalValue
          : getRank(item) === getRank(equalValue) &&
            compare(item, equalValue) === 0)),
  };
}

/** Rows of a column where a number is either a number or its text. */
function getEqualRows(
  area: Area,
  { equalText, equalValue = 0 }: Criterion,
): readonly number[] {
  const index = area.sheet.getIndex(area);
  const rows = index.getRows(equalValue);
  const textRows = [
    ...(typeof equalValue === 'number'
      ? index.getRowsOfNumericTexts(equalValue)
      : []),
    ...(equalText === undefined ? [] : index.getRows(equalText)),
  ];

  return textRows.length > 0
    ? [...rows, ...textRows].sort((row, otherRow) => row - otherRow)
    : rows;
}

function parseBoolean(text: string): boolean | undefined {
  const upperText = text.toUpperCase();

  return upperText === 'TRUE' || (upperText === 'FALSE' ? false : undefined);
}

function parseEqualCriterion(
  text: string,
  hasNoOperator: boolean,
  usesDates1904: boolean,
): Criterion {
  if (text === '') {
    return {
      isMet: (item) => item === undefined || (hasNoOperator && item === ''),
    };
  }
  const value = parseNumber(text, usesDates1904) ?? parseBoolean(text);

  if (value !== undefined) {
    return createEqualCriterion(value, isPlainNumber(text) ? undefined : text);
  }
  if (ERROR.test(text)) {
    return {
      isMet: (item) => isError(item) && item.error === text.toUpperCase(),
    };
  }
  if (hasWildcard(text)) {
    const isMatch = createMatcher(text);

    return { isMet: (item) => typeof item === 'string' && isMatch(item) };
  }
  return createEqualCriterion(text);
}
