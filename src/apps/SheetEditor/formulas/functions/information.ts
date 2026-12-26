import { getAddress } from '../addresses';
import { runSafely } from '../helpers/broadcast';
import { UnsupportedError } from '../helpers/UnsupportedError';
import {
  fail,
  isError,
  Reference,
  type Scalar,
  toNumber,
  toText,
} from '../helpers/values';
import {
  define,
  each,
  type FunctionDefinitions,
  getArea,
  getTopLeft,
} from './define';

/** In the order of their numbers, from 1. */
const ERRORS = [
  '#NULL!',
  '#DIV/0!',
  '#VALUE!',
  '#REF!',
  '#NAME?',
  '#NUM!',
  '#N/A',
];

export const INFORMATION_FUNCTIONS: FunctionDefinitions = {
  CELL: define(
    'type, [reference]',
    'Something about a cell: address, col, contents, row or type',
    ([type, reference], evaluator) => {
      // It would be the last cell that changed
      if (reference === undefined) {
        throw UnsupportedError.instance;
      }
      const { left, sheet, top } = getArea(reference);

      switch (toText(evaluator.toSingle(type)).toLowerCase()) {
        case 'address':
          return getAddress({ column: left, row: top }).replace(
            /^([A-Z]+)/,
            '$$$1$$',
          );
        case 'col':
          return left + 1;
        case 'contents':
          return sheet.read(top, left);
        case 'row':
          return top + 1;
        case 'type': {
          const value = sheet.read(top, left);

          if (value === undefined) {
            return 'b';
          }
          return typeof value === 'string' ? 'l' : 'v';
        }
        default:
          throw UnsupportedError.instance;
      }
    },
  ),
  'ERROR.TYPE': define(
    'error',
    'Number of an error, from 1 to 7',
    each(['any'], (value) => {
      const index = isError(value) ? ERRORS.indexOf(value.error) : -1;

      return index < 0 ? fail('#N/A') : index + 1;
    }),
  ),
  ISBLANK: test('is empty', (value) => value === undefined),
  ISERR: test('is an error other than #N/A', (value) =>
    isError(value) && value.error !== '#N/A'),
  ISERROR: test('is an error', isError),
  ISEVEN: define(
    'number',
    'TRUE if a number is even',
    each(['number'], (value) => Math.trunc(value) % 2 === 0),
  ),
  ISLOGICAL: test('is TRUE or FALSE', (value) => typeof value === 'boolean'),
  ISNA: test('is the error #N/A', (value) =>
    isError(value) && value.error === '#N/A'),
  ISNONTEXT: test('is not a text', (value) => typeof value !== 'string'),
  ISNUMBER: test('is a number', (value) => typeof value === 'number'),
  ISODD: define(
    'number',
    'TRUE if a number is odd',
    each(['number'], (value) => Math.trunc(value) % 2 !== 0),
  ),
  ISREF: define(
    'value',
    'TRUE if a value is a reference',
    ([value]) => value instanceof Reference,
  ),
  ISTEXT: test('is a text', (value) => typeof value === 'string'),
  N: define(
    'value',
    'Number of a value, 0 for a text',
    ([value], { usesDates1904 }) => {
      const first = getTopLeft(value);

      return typeof first === 'string' ? 0 : toNumber(first, usesDates1904);
    },
  ),
  NA: define('', 'The error #N/A', () => fail('#N/A')),
};

/** Function that tells whether a value, which may be an error, is of a kind. */
function test(help: string, isOfKind: (value: Scalar) => boolean) {
  return define('value', `TRUE if a value ${help}`, ([value], evaluator) =>
    evaluator.lift([runSafely(() => evaluator.toOperand(value))], isOfKind),
  );
}
