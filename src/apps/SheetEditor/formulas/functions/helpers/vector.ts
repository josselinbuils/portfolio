import { spend } from '../../helpers/budget';
import { type Evaluator } from '../../helpers/Evaluator';
import {
  compare,
  fail,
  getRank,
  isMatrix,
  Reference,
  type Scalar,
  type Value,
} from '../../helpers/values';
import { createMatcher, hasWildcard } from './wildcards';

/** Row or column in which a value is searched. */
export type Vector = {
  get: (index: number) => Scalar;
  /** Index of a value, whatever the case of a text, -1 if it is not there. */
  indexOf: (value: NonNullable<Scalar>) => number;
  length: number;
};

export function createSimpleVector(
  length: number,
  get: (index: number) => Scalar,
): Vector {
  const vector = {
    get,
    indexOf: (value: NonNullable<Scalar>) =>
      findIndex(
        vector,
        (item) =>
          item !== undefined &&
          getRank(item) === getRank(value) &&
          compare(item, value) === 0,
      ),
    length,
  };

  return vector;
}

/** One of the columns of a table, or one of its rows. */
export function createVector(
  value: Value,
  isColumn: boolean,
  index: number,
  evaluator: Evaluator,
): Vector {
  const { columnCount, rowCount } = getSize(value);

  if (index >= (isColumn ? columnCount : rowCount)) {
    fail('#REF!');
  }
  if (!(value instanceof Reference)) {
    const matrix = evaluator.toMatrix(value);
    const values = isColumn ? matrix.map((row) => row[index]) : matrix[index];

    return createSimpleVector(values.length, (place) => values[place]);
  }
  const { area } = value;
  const { bottom, left, right, sheet, top } = evaluator.workbook.clip(area);

  if (!isColumn) {
    return createSimpleVector(right - left + 1, (place) =>
      sheet.read(top + index, left + place, area),
    );
  }
  const range = { bottom, left: left + index, right: left + index, top };

  return {
    get: (place) => sheet.read(top + place, left + index, range),
    indexOf: (item) =>
      typeof item === 'object'
        ? -1
        : (sheet.getIndex(range).getRows(item).at(0) ?? -1),
    length: bottom - top + 1,
  };
}

/** Exact match, where a text may have wildcards. */
export function findExact(
  vector: Vector,
  value: NonNullable<Scalar>,
  hasWildcards = true,
): number {
  if (!hasWildcards || typeof value !== 'string' || !hasWildcard(value)) {
    return vector.indexOf(value);
  }
  const isMatch = createMatcher(value);

  return findIndex(vector, (item) => typeof item === 'string' && isMatch(item));
}

export function findIndex(
  { get, length }: Vector,
  isFound: (value: Scalar) => boolean,
): number {
  for (let index = 0; index < length; index++) {
    spend(1);
    if (isFound(get(index))) {
      return index;
    }
  }
  return -1;
}

/**
 * Last index of the values that are not after another one in a sorted vector, -1 if there is none.
 * The values of the other types are skipped.
 */
export function findSorted(
  { get, length }: Vector,
  value: NonNullable<Scalar>,
  isDescending = false,
): number {
  const rank = getRank(value);
  let low = 0;
  let high = length - 1;
  let found = -1;
  let hasEqualValue = false;

  while (low <= high) {
    const middle = (low + high) >> 1;
    let index = middle;

    while (index <= high && getRank(get(index)) !== rank) {
      index++;
    }
    if (index > high) {
      high = middle - 1;
      continue;
    }
    const order = compare(get(index), value);

    // Once the value is found, only the next same ones count, like Excel does if the values are not sorted
    if (
      order === 0 ||
      (!hasEqualValue && (isDescending ? order > 0 : order < 0))
    ) {
      found = index;
      hasEqualValue = order === 0;
      low = index + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

export function getSize(value: Value): {
  columnCount: number;
  rowCount: number;
} {
  if (value instanceof Reference) {
    const { bottom, left, right, top } = value.area;

    return { columnCount: right - left + 1, rowCount: bottom - top + 1 };
  }
  return isMatrix(value)
    ? { columnCount: value[0].length, rowCount: value.length }
    : { columnCount: 1, rowCount: 1 };
}
