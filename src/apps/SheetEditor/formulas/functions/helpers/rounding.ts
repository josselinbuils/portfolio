export function ceiling(value: number, digits = 0): number {
  return roundWith(Math.ceil, value, digits);
}

/** Towards zero. */
export function floor(value: number, digits = 0): number {
  return roundWith(Math.floor, value, digits);
}

/** The halves go away from zero. */
export function round(value: number, digits = 0): number {
  return roundWith(Math.round, value, digits);
}

/** Keeps the 15 digits that Excel shows, without the error of the binary numbers. */
export function trim15(value: number): number {
  return Number(value.toPrecision(15));
}

function roundWith(
  roundInteger: (value: number) => number,
  value: number,
  digits: number,
): number {
  const count = Math.trunc(digits);
  const scaledValue = scale(Math.abs(trim15(value)), count);

  return Number.isFinite(scaledValue)
    ? Math.sign(value) * scale(roundInteger(scaledValue), -count)
    : value;
}

/** Moves the decimal separator in the text of the number, as a multiplication would not be exact. */
function scale(value: number, digits: number): number {
  const [mantissa, exponent = '0'] = String(value).split('e');

  return Number(`${mantissa}e${Number(exponent) + digits}`);
}
