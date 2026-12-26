import { runSafely } from '../helpers/broadcast';
import { spend } from '../helpers/budget';
import { type Evaluator } from '../helpers/Evaluator';
import {
  fail,
  isError,
  isMatrix,
  parseNumber,
  Reference,
  type Scalar,
  toNumber,
  type Value,
} from '../helpers/values';
import {
  define,
  each,
  forEachValue,
  type FunctionDefinitions,
  getArea,
  getNumbers,
  isList,
} from './define';
import { forEachMatch } from './helpers/criteria';

const CONDITIONS = 'range, criterion, …';

export const STATISTICAL_FUNCTIONS: FunctionDefinitions = {
  AVEDEV: define(
    'number, …',
    'Average distance to the average',
    (values, evaluator) => {
      const numbers = getNumbers(values, evaluator);

      if (numbers.length === 0) {
        fail('#NUM!');
      }
      const average = getAverage(numbers);

      return getAverage(numbers.map((value) => Math.abs(value - average)));
    },
  ),
  AVERAGE: define('number, …', 'Average of numbers', (values, evaluator) =>
    getAverage(getNumbers(values, evaluator)),
  ),
  AVERAGEA: define(
    'value, …',
    'Average of values, where a text is 0 and TRUE is 1',
    (values, evaluator) => getAverage(getAllNumbers(values, evaluator)),
  ),
  AVERAGEIF: define(
    'range, criterion, [average_range]',
    'Average of the numbers whose cells meet a criterion',
    ([range, criterion, resultRange = range], evaluator) =>
      reduceMatches(
        [resultRange, range, criterion],
        evaluator,
        getAverage,
        true,
      ),
  ),
  AVERAGEIFS: define(
    `average_range, ${CONDITIONS}`,
    'Average of the numbers whose cells meet all the criteria',
    (values, evaluator) => reduceMatches(values, evaluator, getAverage),
  ),
  COUNT: define(
    'value, …',
    'Counts the numbers',
    (values, { usesDates1904 }) => {
      let count = 0;

      for (const value of values) {
        if (isList(value)) {
          forEachValue(value, (item) => {
            count += typeof item === 'number' ? 1 : 0;
          });
        } else if (typeof value === 'string') {
          count += parseNumber(value, usesDates1904) === undefined ? 0 : 1;
        } else {
          count += isError(value) ? 0 : 1;
        }
      }
      return count;
    },
  ),
  COUNTA: define(
    'value, …',
    'Counts the cells that are not empty',
    (values) => {
      let count = 0;

      for (const value of values) {
        if (isList(value)) {
          forEachValue(value, () => count++);
        } else {
          count++;
        }
      }
      return count;
    },
  ),
  COUNTBLANK: define('range', 'Counts the empty cells', ([value]) => {
    const { bottom, left, right, top } = getArea(value);
    let count = (bottom - top + 1) * (right - left + 1);

    forEachValue(value, (item) => {
      count -= item === '' ? 0 : 1;
    });
    return count;
  }),
  COUNTIF: define(
    'range, criterion',
    'Counts the cells that meet a criterion',
    countMatches,
  ),
  COUNTIFS: define(
    CONDITIONS,
    'Counts the cells that meet all the criteria',
    countMatches,
  ),
  DEVSQ: define(
    'number, …',
    'Adds the squares of the distances to the average',
    (values, evaluator) => {
      const numbers = getNumbers(values, evaluator);

      return numbers.length > 0 ? getSquares(numbers) : fail('#NUM!');
    },
  ),
  LARGE: define(
    'numbers, rank',
    'Number at a rank from the largest one',
    ([values, rank], evaluator) => {
      const numbers = getSortedNumbers(values, evaluator);

      return evaluator.lift([rank], (value) =>
        getItem(
          numbers,
          numbers.length - Math.ceil(toNumber(value, evaluator.usesDates1904)),
        ),
      );
    },
  ),
  MAX: define('number, …', 'Largest number', (values, evaluator) =>
    getMax(getNumbers(values, evaluator)),
  ),
  MAXA: define(
    'value, …',
    'Largest value, where a text is 0 and TRUE is 1',
    (values, evaluator) => getMax(getAllNumbers(values, evaluator)),
  ),
  MAXIFS: define(
    `max_range, ${CONDITIONS}`,
    'Largest number whose cells meet all the criteria',
    (values, evaluator) => reduceMatches(values, evaluator, getMax),
  ),
  MEDIAN: define(
    'number, …',
    'Number in the middle, once they are sorted',
    (values, evaluator) =>
      getPercentile(getAllSortedNumbers(values, evaluator), 0.5),
  ),
  MIN: define('number, …', 'Smallest number', (values, evaluator) =>
    getMin(getNumbers(values, evaluator)),
  ),
  MINA: define(
    'value, …',
    'Smallest value, where a text is 0 and TRUE is 1',
    (values, evaluator) => getMin(getAllNumbers(values, evaluator)),
  ),
  MINIFS: define(
    `min_range, ${CONDITIONS}`,
    'Smallest number whose cells meet all the criteria',
    (values, evaluator) => reduceMatches(values, evaluator, getMin),
  ),
  MODE: define('number, …', 'Most frequent number', getMode),
  'MODE.SNGL': define('number, …', 'Most frequent number', getMode),
  PERCENTILE: define(
    'numbers, part',
    'Number under which there is a part of the others, from 0 to 1',
    calculatePercentile,
  ),
  'PERCENTILE.INC': define(
    'numbers, part',
    'Number under which there is a part of the others, from 0 to 1',
    calculatePercentile,
  ),
  POISSON: define(
    'count, average, is_cumulative',
    'Poisson distribution',
    each(['number', 'number', 'boolean'], (events, average, isCumulative) => {
      const count = Math.trunc(events);

      if (count < 0 || average < 0) {
        fail('#NUM!');
      }
      let term = Math.exp(-average);
      let sum = term;

      for (let index = 1; index <= count && index < 1e6; index++) {
        spend(1);
        term *= average / index;
        sum += term;
      }
      return isCumulative ? sum : term;
    }),
  ),
  QUARTILE: define(
    'numbers, quarter',
    'Smallest number, quartile or largest number, from 0 to 4',
    calculateQuartile,
  ),
  'QUARTILE.INC': define(
    'numbers, quarter',
    'Smallest number, quartile or largest number, from 0 to 4',
    calculateQuartile,
  ),
  RANK: define(
    'number, numbers, [is_ascending]',
    'Rank of a number among others',
    getNumberRank,
  ),
  'RANK.EQ': define(
    'number, numbers, [is_ascending]',
    'Rank of a number among others',
    getNumberRank,
  ),
  SMALL: define(
    'numbers, rank',
    'Number at a rank from the smallest one',
    ([values, rank], evaluator) => {
      const numbers = getSortedNumbers(values, evaluator);

      return evaluator.lift([rank], (value) =>
        getItem(
          numbers,
          Math.ceil(toNumber(value, evaluator.usesDates1904)) - 1,
        ),
      );
    },
  ),
  STDEV: define('number, …', 'Standard deviation of a sample', (...input) =>
    Math.sqrt(getSampleVariance(...input)),
  ),
  'STDEV.P': define(
    'number, …',
    'Standard deviation of a population',
    (...input) => Math.sqrt(getPopulationVariance(...input)),
  ),
  'STDEV.S': define('number, …', 'Standard deviation of a sample', (...input) =>
    Math.sqrt(getSampleVariance(...input)),
  ),
  STDEVP: define(
    'number, …',
    'Standard deviation of a population',
    (...input) => Math.sqrt(getPopulationVariance(...input)),
  ),
  SUMIF: define(
    'range, criterion, [sum_range]',
    'Adds the numbers whose cells meet a criterion',
    ([range, criterion, resultRange = range], evaluator) =>
      reduceMatches([resultRange, range, criterion], evaluator, getSum, true),
  ),
  SUMIFS: define(
    `sum_range, ${CONDITIONS}`,
    'Adds the numbers whose cells meet all the criteria',
    (values, evaluator) => reduceMatches(values, evaluator, getSum),
  ),
  VAR: define('number, …', 'Variance of a sample', getSampleVariance),
  'VAR.P': define(
    'number, …',
    'Variance of a population',
    getPopulationVariance,
  ),
  'VAR.S': define('number, …', 'Variance of a sample', getSampleVariance),
  VARP: define('number, …', 'Variance of a population', getPopulationVariance),
};

export function getAverage(numbers: readonly number[]): number {
  return numbers.length > 0
    ? getSum(numbers) / numbers.length
    : fail('#DIV/0!');
}

export function getItem(numbers: ArrayLike<number>, index: number): number {
  return index >= 0 && index < numbers.length ? numbers[index] : fail('#NUM!');
}

export function getMax(numbers: readonly number[]): number {
  return numbers.length > 0
    ? numbers.reduce((max, value) => Math.max(max, value))
    : 0;
}

export function getMin(numbers: readonly number[]): number {
  return numbers.length > 0
    ? numbers.reduce((min, value) => Math.min(min, value))
    : 0;
}

/** Between two numbers if needed, among sorted ones. */
export function getPercentile(
  numbers: ArrayLike<number>,
  part: number,
): number {
  if (part < 0 || part > 1) {
    fail('#NUM!');
  }
  const position = part * (numbers.length - 1);
  const index = Math.floor(position);
  const number = getItem(numbers, index);

  return position === index
    ? number
    : number + (position - index) * (numbers[index + 1] - number);
}

export function getSum(numbers: readonly number[]): number {
  return numbers.reduce((sum, value) => sum + value, 0);
}

/** The removed count is 1 for a sample, 0 for a whole population. */
export function getVariance(
  numbers: readonly number[],
  removedCount: number,
): number {
  return numbers.length > removedCount
    ? getSquares(numbers) / (numbers.length - removedCount)
    : fail('#DIV/0!');
}

function calculatePercentile([values, part]: Value[], evaluator: Evaluator) {
  const numbers = getSortedNumbers(values, evaluator);

  return evaluator.lift([part], (value) =>
    getPercentile(numbers, toNumber(value, evaluator.usesDates1904)),
  );
}

function calculateQuartile([values, quarter]: Value[], evaluator: Evaluator) {
  const numbers = getSortedNumbers(values, evaluator);

  return evaluator.lift([quarter], (value) =>
    getPercentile(
      numbers,
      Math.trunc(toNumber(value, evaluator.usesDates1904)) / 4,
    ),
  );
}

function countMatches(values: Value[], evaluator: Evaluator) {
  return liftCriteria(values, 1, evaluator, (criteria) =>
    forEachMatch(criteria, evaluator),
  );
}

/** Numbers of the arguments, where the texts of the cells are 0 and the booleans are 0 or 1. */
function getAllNumbers(
  values: readonly Value[],
  { usesDates1904 }: Evaluator,
): number[] {
  const numbers: number[] = [];

  for (const value of values) {
    if (isList(value)) {
      forEachValue(value, (item) =>
        numbers.push(
          typeof item === 'string' ? 0 : toNumber(item, usesDates1904),
        ),
      );
    } else {
      numbers.push(toNumber(value, usesDates1904));
    }
  }
  return numbers;
}

function getAllSortedNumbers(
  values: readonly Value[],
  evaluator: Evaluator,
): ArrayLike<number> {
  return values.length === 1
    ? getSortedNumbers(values[0], evaluator)
    : new Float64Array(getNumbers(values, evaluator)).sort();
}

/** The values given one by one have to be numbers, unlike the ones of a range. */
function getMode(values: Value[], evaluator: Evaluator): number {
  const numbers = getNumbers(
    values.map((value) => {
      const isSingle =
        !isMatrix(value) &&
        (!(value instanceof Reference) ||
          (value.area.top === value.area.bottom &&
            value.area.left === value.area.right));
      const item = isSingle ? evaluator.toSingle(value) : value;

      return isSingle && typeof item !== 'number' && !isError(item)
        ? fail('#VALUE!')
        : item;
    }),
    evaluator,
  );
  const counts = new Map<number, number>();
  let mode = 0;
  let max = 1;

  for (const value of numbers) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  for (const [value, count] of counts) {
    if (count > max) {
      max = count;
      mode = value;
    }
  }
  return max > 1 ? mode : fail('#N/A');
}

function getNumberRank(
  [value, others, isAscending]: Value[],
  evaluator: Evaluator,
) {
  const numbers = getSortedNumbers(others, evaluator);

  return evaluator.lift([value, isAscending], (item, order) => {
    const number = toNumber(item, evaluator.usesDates1904);
    let low = 0;
    let high = numbers.length;

    while (low < high) {
      const middle = (low + high) >> 1;

      if (numbers[middle] < number) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    if (numbers[low] !== number) {
      fail('#N/A');
    }
    if (order) {
      return low + 1;
    }
    let end = low;

    while (numbers[end] === number) {
      end++;
    }
    return numbers.length - end + 1;
  });
}

function getPopulationVariance(values: Value[], evaluator: Evaluator): number {
  return getVariance(getNumbers(values, evaluator), 0);
}

function getSampleVariance(values: Value[], evaluator: Evaluator): number {
  return getVariance(getNumbers(values, evaluator), 1);
}

/** Kept for the other formulas that read the same range. */
function getSortedNumbers(
  value: Value,
  evaluator: Evaluator,
): ArrayLike<number> {
  if (value instanceof Reference && value.areas.length === 1) {
    return value.area.sheet.getSortedNumbers(value.area);
  }
  return new Float64Array(getNumbers([value], evaluator)).sort();
}

/** Sum of the squares of the distances to the average. */
function getSquares(numbers: readonly number[]): number {
  const average = getAverage(numbers);

  return numbers.reduce((sum, value) => sum + (value - average) ** 2, 0);
}

/** Calculates once for each value of the criteria that are arrays. */
function liftCriteria(
  values: readonly Value[],
  firstCriterion: number,
  evaluator: Evaluator,
  run: (values: Value[]) => Scalar,
) {
  const isCriterion = (index: number) =>
    index >= firstCriterion && (index - firstCriterion) % 2 === 0;

  return evaluator.lift(
    // An error is a criterion like another one
    values
      .filter((_, index) => isCriterion(index))
      .map((value) => runSafely(() => evaluator.toOperand(value))),
    (...criteria) =>
      run(
        values.map((value, index) =>
          isCriterion(index) ? criteria[(index - firstCriterion) / 2] : value,
        ),
      ),
  );
}

/** Calculates with the numbers of a first range whose cells meet the criteria. */
function reduceMatches(
  values: readonly Value[],
  evaluator: Evaluator,
  reduce: (numbers: readonly number[]) => number,
  hasAnySize = false,
) {
  return liftCriteria(values, 2, evaluator, ([results, ...conditions]) => {
    const area = getArea(results);
    const firstArea = getArea(conditions[0]);
    const numbers: number[] = [];

    if (
      !hasAnySize &&
      (area.bottom - area.top !== firstArea.bottom - firstArea.top ||
        area.right - area.left !== firstArea.right - firstArea.left)
    ) {
      fail('#VALUE!');
    }
    forEachMatch(conditions, evaluator, (row, column) => {
      const value = area.sheet.read(area.top + row, area.left + column);

      if (typeof value === 'number') {
        numbers.push(value);
      } else if (isError(value)) {
        fail(value.error);
      }
    });
    return reduce(numbers);
  });
}
