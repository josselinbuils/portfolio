import { getDigits, roundDecimal, toDecimal } from './decimal';
import { formatFraction } from './formatFraction';
import { formatGeneral } from './formatGeneral';
import { type Locale } from './getLocale';
import { type FormatToken } from './parseFormat';
import { PADDINGS, spreadDigits } from './spreadDigits';

/** Without the sign. */
export function formatNumber(
  value: number,
  tokens: readonly FormatToken[],
  locale: Locale,
  maxLength?: number,
): { isZero: boolean; text: string } {
  const isPlaceholder = ({ type }: FormatToken) => type === 'placeholder';
  const findIndex = (type: FormatToken['type'], missing: number) => {
    const index = tokens.findIndex((token) => token.type === type);

    return index === -1 ? missing : index;
  };
  const exponentIndex = findIndex('exponent', tokens.length);
  const hasExponent = exponentIndex < tokens.length;
  const slashIndex = findIndex('slash', -1);

  if (
    !hasExponent &&
    tokens.slice(0, Math.max(slashIndex, 0)).some(isPlaceholder) &&
    tokens
      .slice(slashIndex)
      .some((token) => isPlaceholder(token) || token.type === 'digit')
  ) {
    return formatFraction(value, tokens, slashIndex, locale);
  }

  const pointIndex = Math.min(findIndex('point', exponentIndex), exponentIndex);
  const integerPlaceholders = tokens.slice(0, pointIndex).filter(isPlaceholder);
  const decimalPlaceholders = tokens
    .slice(pointIndex, exponentIndex)
    .filter(isPlaceholder);
  const isShownComma = (index: number) =>
    !tokens.slice(0, index).some(isPlaceholder);
  const isSeparator = (index: number) =>
    index < pointIndex && tokens.slice(index, pointIndex).some(isPlaceholder);
  const commaIndexes = tokens.flatMap(({ type }, index) =>
    type === 'comma' && !isShownComma(index) ? index : [],
  );
  const decimal = toDecimal(value);
  let exponent = 0;

  if (hasExponent) {
    // The exponent is a multiple of the number of digits of the integer
    const period = Math.max(integerPlaceholders.length, 1);
    const getExponent = (point: number) =>
      decimal.digits ? Math.floor((point - 1) / period) * period : 0;

    exponent = getExponent(decimal.point);
    const { point } = roundDecimal(
      { ...decimal, point: decimal.point - exponent },
      decimalPlaceholders.length,
    );
    // Rounding may add a digit, such as from 9.99 to 10
    exponent = getExponent(Math.max(point + exponent, decimal.point));
    decimal.point -= exponent;
  } else {
    const percentCount = tokens.filter(({ type }) => type === 'percent').length;
    const thousandsCount = commaIndexes.filter(
      (index) => !isSeparator(index),
    ).length;

    decimal.point += percentCount * 2 - thousandsCount * 3;
  }
  const { decimals, integer } = getDigits(
    roundDecimal(decimal, decimalPlaceholders.length),
  );
  const isZero = !decimals && !integer;
  const hasPlus = tokens.at(exponentIndex)?.text.endsWith('+');
  const exponentSign = exponent < 0 ? '-' : hasPlus && '+';
  const digits = [
    ...spreadDigits(
      integerPlaceholders,
      hasExponent && isZero ? '0'.repeat(integerPlaceholders.length) : integer,
      commaIndexes.some(isSeparator) ? locale.group : '',
    ),
    ...decimalPlaceholders.map(
      ({ text }, index) => decimals.charAt(index) || (PADDINGS[text] ?? ''),
    ),
    ...spreadDigits(
      tokens.slice(exponentIndex).filter(isPlaceholder),
      String(Math.abs(exponent)),
    ).map((text, index) => (index ? text : `${exponentSign || ''}${text}`)),
  ];
  let digitIndex = 0;
  const text = tokens
    .map((token, index) => {
      switch (token.type) {
        case 'comma':
          return isShownComma(index) ? token.text : '';
        case 'exponent':
          return token.text[0];
        case 'general':
        case 'text':
          return formatGeneral(value, locale, maxLength);
        case 'placeholder':
          return digits[digitIndex++];
        case 'point':
          return index === pointIndex ? locale.decimal : token.text;
        default:
          return token.text;
      }
    })
    .join('');

  return { isZero: digits.length > 0 && isZero, text };
}
