import { type TrendLine } from '../types';
import { type FormatNumber } from './texts';

/** Piece of an equation. */
export type TextPart = { isRaised?: boolean; text: string };

export const TREND_COLOR = '#000000';

const DECIMAL_COUNT = 4;
const DIGIT_COUNT = 5;
const LARGE = 1e10;
const NAMES: Record<Exclude<TrendLine['kind'], 'movingAverage'>, string> = {
  exponential: 'Expon.',
  linear: 'Linear',
  logarithmic: 'Log.',
  polynomial: 'Poly.',
  power: 'Power',
};

/** With as many digits as Excel, unless the file has a format. */
export function formatCoefficient(
  value: number,
  format: string | undefined,
  formatNumber: FormatNumber,
): string {
  const size = Math.abs(value);

  if (format !== undefined && format !== 'General') {
    return formatNumber(value, format);
  }
  return size >= LARGE || (size > 0 && size < 10 ** -DECIMAL_COUNT)
    ? formatNumber(value, '0E+00')
    : formatNumber(
        Number(Number(value.toPrecision(DIGIT_COUNT)).toFixed(DECIMAL_COUNT)),
        'General',
      );
}

/** From the coefficients of the powers, the constant first. */
export function getEquation(
  kind: TrendLine['kind'],
  coefficients: readonly number[],
  formatValue: (value: number) => string,
): TextPart[] {
  if (kind === 'exponential' || kind === 'power') {
    const [factor, exponent] = coefficients.map(formatValue);

    return kind === 'power'
      ? [{ text: `y = ${factor}x` }, { isRaised: true, text: exponent }]
      : [{ text: `y = ${factor}e` }, { isRaised: true, text: `${exponent}x` }];
  }
  const variable = kind === 'logarithmic' ? 'ln(x)' : 'x';
  const terms = coefficients
    .map((value, power) => ({
      isNegative: value < 0,
      power,
      text: formatValue(Math.abs(value)),
    }))
    .filter(({ text }) => text !== '0')
    .toReversed();

  if (terms.length === 0) {
    return [{ text: 'y = 0' }];
  }
  return terms.flatMap(({ isNegative, power, text }, index) => {
    const sign =
      index === 0 ? `y = ${isNegative ? '-' : ''}` : isNegative ? ' - ' : ' + ';
    const factor = power > 0 && text === '1' ? '' : text;

    return [
      { text: `${sign}${factor}${power > 0 ? variable : ''}` },
      ...(power > 1 ? [{ isRaised: true, text: String(power) }] : []),
    ];
  });
}

export function getTrendName(
  { kind, name, period }: TrendLine,
  seriesName: string,
): string {
  return (
    name ??
    `${kind === 'movingAverage' ? `${period} per. Mov. Avg.` : NAMES[kind]} (${seriesName})`
  );
}
