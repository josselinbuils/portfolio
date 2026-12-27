/** Digits with neither zeros at the end nor, but for the numbers under 1, at the start. */
export type Decimal = {
  digits: string;
  /** Position of the decimal separator in the digits, may be outside of them. */
  point: number;
};

/** Splits into the digits of the integer, none for 0, and the ones of the decimals. */
export function getDigits({ digits, point }: Decimal): {
  decimals: string;
  integer: string;
} {
  if (!digits) {
    return { decimals: '', integer: '' };
  }
  const integerLength = Math.max(point, 0);

  return {
    decimals: '0'.repeat(Math.max(-point, 0)) + digits.slice(integerLength),
    integer: digits.slice(0, integerLength).padEnd(integerLength, '0'),
  };
}

export function roundDecimal(
  { digits, point }: Decimal,
  decimalCount: number,
): Decimal {
  const keptCount = point + decimalCount;

  if (keptCount >= digits.length) {
    return { digits, point };
  }
  if (keptCount < 0) {
    return { digits: '', point: 0 };
  }
  const rounded = String(
    Number(digits.slice(0, keptCount)) + (digits[keptCount] >= '5' ? 1 : 0),
  );

  return rounded === '0'
    ? { digits: '', point: 0 }
    : {
        digits: rounded.replace(/0+$/, ''),
        point: point + rounded.length - keptCount,
      };
}

/** Keeps 15 digits, like Excel, which hides most of the errors of the binary numbers. */
export function toDecimal(value: number): Decimal {
  if (!value) {
    return { digits: '', point: 0 };
  }
  const [mantissa, exponent] = Math.abs(value).toExponential(14).split('e');

  return {
    digits: mantissa.replace('.', '').replace(/0+$/, ''),
    point: Number(exponent) + 1,
  };
}
