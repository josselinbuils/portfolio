import { power } from '../helpers/calculateOperation';
import { type Evaluator } from '../helpers/Evaluator';
import { fail, isError, type Value } from '../helpers/values';
import { define, each, type FunctionDefinitions, getNumbers } from './define';
import { ceiling, floor, round, trim15 } from './helpers/rounding';

const PAIRS = { arrayArguments: [0, 1] };

export const MATH_FUNCTIONS: FunctionDefinitions = {
  ABS: define('number', 'Number without its sign', each(['number'], Math.abs)),
  ACOS: define(
    'number',
    'Angle whose cosine is a number',
    each(['number'], Math.acos),
  ),
  ACOSH: define(
    'number',
    'Inverse hyperbolic cosine',
    each(['number'], Math.acosh),
  ),
  ASIN: define(
    'number',
    'Angle whose sine is a number',
    each(['number'], Math.asin),
  ),
  ASINH: define(
    'number',
    'Inverse hyperbolic sine',
    each(['number'], Math.asinh),
  ),
  ATAN: define(
    'number',
    'Angle whose tangent is a number',
    each(['number'], Math.atan),
  ),
  ATAN2: define(
    'x, y',
    'Angle of the line from the origin to a point',
    each(['number', 'number'], (x, y) =>
      x === 0 && y === 0 ? fail('#DIV/0!') : Math.atan2(y, x),
    ),
  ),
  ATANH: define(
    'number',
    'Inverse hyperbolic tangent',
    each(['number'], Math.atanh),
  ),
  CEILING: define(
    'number, multiple',
    'Rounds up to a multiple',
    each(['number', 'number'], (value, multiple) => {
      if (value > 0 && multiple < 0) {
        fail('#NUM!');
      }
      return multiple === 0
        ? 0
        : Math.ceil(trim15(value / multiple)) * multiple;
    }),
  ),
  COMBIN: define(
    'number, count',
    'Number of ways to choose some items among others',
    each(['number', 'number'], (value, chosen) => {
      const total = Math.trunc(value);
      const count = Math.trunc(chosen);

      if (count < 0 || total < count) {
        fail('#NUM!');
      }
      const factorCount = Math.min(count, total - count);
      let result = 1;

      for (let index = 1; index <= factorCount && result < Infinity; index++) {
        result = (result * (total - factorCount + index)) / index;
      }
      return Math.round(result);
    }),
  ),
  COS: define(
    'angle',
    'Cosine of an angle in radians',
    each(['number'], Math.cos),
  ),
  COSH: define('number', 'Hyperbolic cosine', each(['number'], Math.cosh)),
  DEGREES: define(
    'angle',
    'Converts radians to degrees',
    each(['number'], (angle) => (angle * 180) / Math.PI),
  ),
  EVEN: define(
    'number',
    'Rounds away from zero to an even integer',
    each(
      ['number'],
      (value) => Math.sign(value) * Math.ceil(Math.abs(value) / 2) * 2,
    ),
  ),
  EXP: define('number', 'E raised to a power', each(['number'], Math.exp)),
  FACT: define(
    'number',
    'Product of the integers up to a number',
    each(['number'], (value) => {
      if (value < 0 || value >= 171) {
        fail('#NUM!');
      }
      let result = 1;

      for (let factor = 2; factor <= value; factor++) {
        result *= factor;
      }
      return result;
    }),
  ),
  FLOOR: define(
    'number, multiple',
    'Rounds down to a multiple',
    each(['number', 'number'], (value, multiple) => {
      if (value > 0 && multiple < 0) {
        fail('#NUM!');
      }
      if (multiple === 0) {
        return value === 0 ? 0 : fail('#DIV/0!');
      }
      return Math.floor(trim15(value / multiple)) * multiple;
    }),
  ),
  INT: define(
    'number',
    'Rounds down to an integer',
    each(['number'], Math.floor),
  ),
  LN: define('number', 'Natural logarithm', each(['number'], Math.log)),
  LOG: define(
    'number, [base]',
    'Logarithm, in base 10 if there is no other one',
    each(['number', 'number?'], (value, base = 10) => {
      if (value <= 0 || base <= 0) {
        fail('#NUM!');
      }
      if (base === 1) {
        fail('#DIV/0!');
      }
      return base === 10 ? Math.log10(value) : Math.log(value) / Math.log(base);
    }),
  ),
  LOG10: define('number', 'Logarithm in base 10', each(['number'], Math.log10)),
  MOD: define(
    'number, divisor',
    'Remainder of a division, with the sign of the divisor',
    each(['number', 'number'], (value, divisor) =>
      divisor === 0
        ? fail('#DIV/0!')
        : value - divisor * Math.floor(value / divisor),
    ),
  ),
  MROUND: define(
    'number, multiple',
    'Rounds to the closest multiple',
    each(['number', 'number'], (value, multiple) => {
      if (value * multiple < 0) {
        fail('#NUM!');
      }
      return multiple === 0 ? 0 : round(value / multiple, 0) * multiple;
    }),
  ),
  ODD: define(
    'number',
    'Rounds away from zero to an odd integer',
    each(['number'], (value) => {
      const size = Math.ceil(Math.abs(value));

      return (value < 0 ? -1 : 1) * (size % 2 === 0 ? size + 1 : size);
    }),
  ),
  PI: define('', 'The number 3.14159265358979', () => Math.PI),
  POWER: define(
    'number, power',
    'Number raised to a power',
    each(['number', 'number'], power),
  ),
  PRODUCT: define('number, …', 'Multiplies numbers', (values, evaluator) =>
    getProduct(getNumbers(values, evaluator)),
  ),
  QUOTIENT: define(
    'number, divisor',
    'Integer part of a division',
    each(['number', 'number'], (value, divisor) =>
      divisor === 0 ? fail('#DIV/0!') : Math.trunc(value / divisor),
    ),
  ),
  RADIANS: define(
    'angle',
    'Converts degrees to radians',
    each(['number'], (angle) => (angle / 180) * Math.PI),
  ),
  RAND: define('', 'Random number from 0 to 1', () => Math.random(), {
    isVolatile: true,
  }),
  RANDBETWEEN: define(
    'min, max',
    'Random integer between two numbers',
    each(['number', 'number'], (min, max) => {
      const first = Math.ceil(min);
      const last = Math.floor(max);

      return first > last
        ? fail('#NUM!')
        : first + Math.floor(Math.random() * (last - first + 1));
    }),
    { isVolatile: true },
  ),
  ROUND: define(
    'number, digits',
    'Rounds to a number of decimals',
    each(['number', 'number'], round),
  ),
  ROUNDDOWN: define(
    'number, digits',
    'Rounds towards zero',
    each(['number', 'number'], floor),
  ),
  ROUNDUP: define(
    'number, digits',
    'Rounds away from zero',
    each(['number', 'number'], ceiling),
  ),
  SIGN: define(
    'number',
    '1, 0 or -1 depending on the sign',
    each(['number'], Math.sign),
  ),
  SIN: define(
    'angle',
    'Sine of an angle in radians',
    each(['number'], Math.sin),
  ),
  SINH: define('number', 'Hyperbolic sine', each(['number'], Math.sinh)),
  SQRT: define('number', 'Square root', each(['number'], Math.sqrt)),
  SUM: define('number, …', 'Adds numbers', (values, evaluator) =>
    getNumbers(values, evaluator).reduce((sum, value) => sum + value, 0),
  ),
  SUMPRODUCT: define(
    'array, …',
    'Multiplies the values at the same place in some ranges, then adds the results',
    (values, evaluator) => {
      const matrices = values.map((value) => evaluator.toMatrix(value));
      const [first] = matrices;

      if (
        matrices.some(
          (matrix) =>
            matrix.length !== first.length ||
            matrix[0].length !== first[0].length,
        )
      ) {
        fail('#VALUE!');
      }
      // The texts only count for 0 in the arrays
      if (first.length === 1 && first[0].length === 1) {
        for (const [[value]] of matrices) {
          if (typeof value === 'string') {
            fail('#VALUE!');
          }
        }
      }
      let sum = 0;

      for (let row = 0; row < first.length; row++) {
        for (let column = 0; column < first[row].length; column++) {
          let product = 1;

          for (const matrix of matrices) {
            const value = matrix[row][column];

            if (isError(value)) {
              fail(value.error);
            }
            product *= typeof value === 'number' ? value : 0;
          }
          sum += product;
        }
      }
      return sum;
    },
    { arrayArguments: Array.from({ length: 255 }, (_, index) => index) },
  ),
  SUMSQ: define(
    'number, …',
    'Adds the squares of numbers',
    (values, evaluator) =>
      getNumbers(values, evaluator).reduce((sum, value) => sum + value ** 2, 0),
  ),
  SUMX2MY2: define(
    'xs, ys',
    'Adds the differences of squares',
    (values, evaluator) =>
      sumPairs(values, evaluator, (x, y) => x ** 2 - y ** 2),
    PAIRS,
  ),
  SUMX2PY2: define(
    'xs, ys',
    'Adds the sums of squares',
    (values, evaluator) =>
      sumPairs(values, evaluator, (x, y) => x ** 2 + y ** 2),
    PAIRS,
  ),
  SUMXMY2: define(
    'xs, ys',
    'Adds the squares of the differences',
    (values, evaluator) => sumPairs(values, evaluator, (x, y) => (x - y) ** 2),
    PAIRS,
  ),
  TAN: define(
    'angle',
    'Tangent of an angle in radians',
    each(['number'], Math.tan),
  ),
  TANH: define('number', 'Hyperbolic tangent', each(['number'], Math.tanh)),
  TRUNC: define(
    'number, [digits]',
    'Removes the decimals',
    each(['number', 'number?'], floor),
  ),
};

export function getProduct(numbers: readonly number[]): number {
  return numbers.length > 0
    ? numbers.reduce((product, value) => product * value)
    : 0;
}

function sumPairs(
  values: readonly Value[],
  evaluator: Evaluator,
  calculate: (x: number, y: number) => number,
): number {
  const [xs, ys] = values.map((value) => evaluator.toMatrix(value).flat());

  if (xs.length !== ys.length) {
    fail('#N/A');
  }
  let hasPair = false;
  let sum = 0;

  for (const [index, x] of xs.entries()) {
    const y = ys[index];

    if (isError(x)) {
      fail(x.error);
    }
    if (isError(y)) {
      fail(y.error);
    }
    if (typeof x === 'number' && typeof y === 'number') {
      hasPair = true;
      sum += calculate(x, y);
    }
  }
  return hasPair ? sum : fail('#DIV/0!');
}
