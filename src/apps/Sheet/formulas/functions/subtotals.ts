import { createFilterTest } from '../../store/utils/filters';
import { type Evaluator } from '../helpers/Evaluator';
import {
  fail,
  isError,
  isMatrix,
  Reference,
  type Scalar,
  toNumber,
  type Value,
} from '../helpers/values';
import { define, type FunctionDefinitions } from './define';
import { getProduct } from './math';
import {
  getAverage,
  getItem,
  getMax,
  getMin,
  getPercentile,
  getSum,
  getVariance,
} from './statistics';

type Options = {
  /** To count the errors instead of failing. */
  countsErrors?: boolean;
  skipsErrors: boolean;
  /** Whether the rows hidden by a filter do not count. */
  skipsFiltered?: boolean;
  skipsHidden: boolean;
  skipsSubtotals: boolean;
};

/** By their number, from 1. */
const CALCULATIONS: ((numbers: number[], count: number) => number)[] = [
  getAverage,
  ({ length }) => length,
  (_, count) => count,
  getMax,
  getMin,
  getProduct,
  (numbers) => Math.sqrt(getVariance(numbers, 1)),
  (numbers) => Math.sqrt(getVariance(numbers, 0)),
  getSum,
  (numbers) => getVariance(numbers, 1),
  (numbers) => getVariance(numbers, 0),
];

/** The ones that count the numbers and the values. */
const COUNTS = [2, 3];

/** The next ones of AGGREGATE, which need a rank or a part. */
const RANKED_CALCULATIONS: ((
  sortedNumbers: number[],
  rank: number,
) => number)[] = [
  (numbers, rank) => getItem(numbers, numbers.length - Math.ceil(rank)),
  (numbers, rank) => getItem(numbers, Math.ceil(rank) - 1),
  getPercentile,
  (numbers, quarter) => getPercentile(numbers, Math.trunc(quarter) / 4),
];

export const SUBTOTAL_FUNCTIONS: FunctionDefinitions = {
  AGGREGATE: define(
    'function, options, values, …',
    'Like SUBTOTAL, with more functions, and options to skip errors or hidden rows',
    ([functionNumber, option, ...values], evaluator) => {
      const [index, code] = [functionNumber, option].map((value) =>
        toInteger(value, evaluator),
      );

      if (code < 0 || code > 7) {
        fail('#VALUE!');
      }
      const options = {
        skipsErrors: [2, 3, 6, 7].includes(code),
        skipsHidden: code % 2 === 1,
        skipsSubtotals: code < 4,
      };

      if (index < 12) {
        return calculate(index, values, options, evaluator);
      }
      if (index === 12) {
        return getPercentile(
          readValues(values, options, evaluator).numbers.sort(compareNumbers),
          0.5,
        );
      }
      const calculateRank = RANKED_CALCULATIONS.at(index - 14);
      const [ranked, rank = 0] = values;

      // The other ones are the most frequent number and rare percentiles
      if (index < 14 || !calculateRank) {
        return fail('#VALUE!');
      }
      const numbers = readValues([ranked], options, evaluator).numbers.sort(
        compareNumbers,
      );

      return evaluator.lift([rank], (value) =>
        calculateRank(numbers, toNumber(value, evaluator.usesDates1904)),
      );
    },
    { arrayArguments: [2] },
  ),
  SUBTOTAL: define(
    'function, range, …',
    'Calculates without the other subtotals: 1 average, 2 count, 4 max, 5 min, 9 sum, and 109 to skip the rows hidden by hand',
    ([functionNumber, ...values], evaluator) => {
      const index = toInteger(functionNumber, evaluator);

      return calculate(
        index % 100,
        values,
        {
          skipsErrors: false,
          skipsFiltered: true,
          skipsHidden: index > 100,
          skipsSubtotals: true,
        },
        evaluator,
      );
    },
  ),
};

function calculate(
  index: number,
  values: readonly Value[],
  options: Options,
  evaluator: Evaluator,
) {
  const calculation = CALCULATIONS.at(index - 1);

  if (index < 1 || !calculation) {
    return fail('#VALUE!');
  }
  const { count, numbers } = readValues(
    values,
    { ...options, countsErrors: COUNTS.includes(index) },
    evaluator,
  );

  return calculation(numbers, count);
}

function compareNumbers(left: number, right: number): number {
  return left - right;
}

/** Numbers, and count of the values that are not empty. */
function readValues(
  values: readonly Value[],
  {
    countsErrors,
    skipsErrors,
    skipsFiltered,
    skipsHidden,
    skipsSubtotals,
  }: Options,
  { workbook }: Evaluator,
): { count: number; numbers: number[] } {
  const numbers: number[] = [];
  let count = 0;

  function add(value: Scalar) {
    if (isError(value)) {
      if (skipsErrors) {
        return;
      }
      if (!countsErrors) {
        fail(value.error);
      }
    }
    count++;

    if (typeof value === 'number') {
      numbers.push(value);
    }
  }

  for (const value of values) {
    if (value instanceof Reference) {
      for (const { sheet, ...range } of value.areas) {
        const isFiltered = skipsFiltered
          ? createFilterTest(sheet.sheet, workbook.getTables())
          : () => false;

        sheet.forEach(range, (item, row, column) => {
          if (
            !isFiltered(row) &&
            !(skipsHidden && sheet.sheet.rows.get(row)?.isHidden) &&
            !(skipsSubtotals && sheet.nodes.get(row, column)?.isSubtotal)
          ) {
            add(item);
          }
        });
      }
    } else if (isMatrix(value)) {
      value.forEach((row) => row.forEach(add));
    } else {
      add(value);
    }
  }
  return { count, numbers };
}

function toInteger(value: Value, evaluator: Evaluator): number {
  return Math.trunc(
    toNumber(evaluator.toSingle(value), evaluator.usesDates1904),
  );
}
