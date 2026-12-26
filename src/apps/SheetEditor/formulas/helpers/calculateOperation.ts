import {
  compare,
  fail,
  isError,
  limitText,
  type Scalar,
  toNumber,
  toText,
} from './values';

export function calculateOperation(
  operator: string,
  left: Scalar,
  right: Scalar,
  usesDates1904: boolean,
): Scalar {
  switch (operator) {
    case '&':
      return limitText(toText(left) + toText(right));
    case '*':
    case '+':
    case '-':
    case '/':
    case '^':
      return calculateNumbers(
        operator,
        toNumber(left, usesDates1904),
        toNumber(right, usesDates1904),
      );
  }
  if (isError(left)) {
    fail(left.error);
  }
  if (isError(right)) {
    fail(right.error);
  }
  const order = compare(left, right);

  switch (operator) {
    case '<':
      return order < 0;
    case '<=':
      return order <= 0;
    case '<>':
      return order !== 0;
    case '=':
      return order === 0;
    case '>':
      return order > 0;
    default:
      return order >= 0;
  }
}

/** Not a number if it cannot be calculated. */
export function power(base: number, exponent: number): number {
  if (base === 0 && exponent <= 0) {
    return exponent === 0 ? Number.NaN : fail('#DIV/0!');
  }
  return base ** exponent;
}

function calculateNumbers(
  operator: '*' | '+' | '-' | '/' | '^',
  left: number,
  right: number,
): number {
  let result: number;

  switch (operator) {
    case '*':
      result = left * right;
      break;
    case '+':
      result = left + right;
      break;
    case '-':
      result = left - right;
      break;
    case '/':
      result = right === 0 ? fail('#DIV/0!') : left / right;
      break;
    case '^':
      result = power(left, right);
      break;
  }
  return Number.isFinite(result) ? result : fail('#NUM!');
}
