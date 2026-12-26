import { type Decimal, getDigits, roundDecimal, toDecimal } from './decimal';
import { type Locale } from './getLocale';

const MAX_LENGTH = 11;

/** Shows as many digits as there is room for, without the sign. */
export function formatGeneral(
  value: number,
  { decimal: separator }: Locale,
  maxLength = MAX_LENGTH,
): string {
  const length = Math.min(maxLength, MAX_LENGTH);
  const decimal = toDecimal(value);
  const integerLength = Math.max(decimal.point, 1);
  const rounded = roundDecimal(
    decimal,
    Math.max(length - integerLength - 1, 0),
  );
  const text = toText(rounded, separator);

  if (
    text.length <= length &&
    // Under 0.0001, rounding would hide too much
    (decimal.point > -4 || rounded.digits === decimal.digits)
  ) {
    return text;
  }
  const getExponent = (point: number) =>
    `E${point < 1 ? '-' : '+'}${String(Math.abs(point - 1)).padStart(2, '0')}`;
  const mantissa = roundDecimal(
    { digits: decimal.digits, point: 1 },
    Math.max(length - getExponent(decimal.point).length - 2, 0),
  );

  return (
    toText({ ...mantissa, point: 1 }, separator) +
    getExponent(decimal.point + mantissa.point - 1)
  );
}

function toText(decimal: Decimal, separator: string): string {
  const { decimals, integer } = getDigits(decimal);

  return (integer || '0') + (decimals && separator + decimals);
}
