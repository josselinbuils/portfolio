import { type Locale } from './getLocale';
import { type FormatToken } from './parseFormat';
import { spreadDigits } from './spreadDigits';

const MAX_DENOMINATOR = 9999;

/** Without the sign. */
export function formatFraction(
  value: number,
  tokens: readonly FormatToken[],
  slashIndex: number,
  { group }: Locale,
): { isZero: boolean; text: string } {
  const isPlaceholder = (token: FormatToken | undefined) =>
    token?.type === 'placeholder';
  const isDigit = (token: FormatToken | undefined) =>
    isPlaceholder(token) || token?.type === 'digit';

  // Literals may be around the slash, such as in # ?" / "?
  const numeratorEnd =
    tokens.findLastIndex(
      (token, index) => index < slashIndex && isPlaceholder(token),
    ) + 1;
  const numeratorStart =
    tokens.findLastIndex(
      (token, index) => index < numeratorEnd && !isPlaceholder(token),
    ) + 1;
  const denominatorStart = tokens.findIndex(
    (token, index) => index > slashIndex && isDigit(token),
  );
  const foundDenominatorEnd = tokens.findIndex(
    (token, index) => index > denominatorStart && !isDigit(token),
  );
  const denominatorEnd =
    foundDenominatorEnd === -1 ? tokens.length : foundDenominatorEnd;
  const integerEnd =
    tokens.findLastIndex(
      (token, index) => index < numeratorStart && isPlaceholder(token),
    ) + 1;

  const integerPlaceholders = tokens.slice(0, integerEnd).filter(isPlaceholder);
  const numeratorPlaceholders = tokens.slice(numeratorStart, numeratorEnd);
  const denominatorText = tokens
    .slice(denominatorStart, denominatorEnd)
    .map(({ text }) => text)
    .join('');
  const has = (placeholders: readonly FormatToken[], text: string) =>
    placeholders.some((token) => token.text === text);

  const hasInteger = integerPlaceholders.length > 0;
  let integer = Math.floor(value);
  let [numerator, denominator] = /[1-9]/.test(denominatorText)
    ? getFixedFraction(
        value - integer,
        Number(denominatorText.replaceAll(/\D/g, '0')),
      )
    : getFraction(value - integer, 10 ** denominatorText.length - 1);

  if (!hasInteger) {
    numerator += integer * denominator;
    integer = 0;
  } else if (numerator === denominator) {
    integer++;
    numerator = 0;
    denominator = 1;
  }
  const isZero = !integer && !numerator;
  const isInteger =
    hasInteger && !numerator && !has(numeratorPlaceholders, '0');
  const hasSpaces =
    has(integerPlaceholders, '?') || has(numeratorPlaceholders, '?');
  const isIntegerHidden =
    hasInteger &&
    !integer &&
    !isInteger &&
    !has(integerPlaceholders, '0') &&
    !(isZero && has(integerPlaceholders, '?'));

  const integerDigits = spreadDigits(
    integerPlaceholders,
    isIntegerHidden ? '' : String(integer),
    tokens.slice(0, integerEnd).some(({ type }) => type === 'comma')
      ? group
      : '',
  );
  const numeratorDigits = spreadDigits(
    numeratorPlaceholders,
    String(numerator),
  );
  let integerIndex = 0;

  const text = tokens
    .map((token, index) => {
      const getHidden = (isKeptAsSpaces: boolean) =>
        isKeptAsSpaces ? ' '.repeat(token.text.length) : '';

      if (index < integerEnd) {
        if (isPlaceholder(token)) {
          return integerDigits[integerIndex++];
        }
        return token.type === 'comma' ? '' : token.text;
      }
      if (index >= denominatorEnd) {
        return token.text;
      }
      if (isInteger) {
        return getHidden(hasSpaces || denominatorText.includes('?'));
      }
      if (index < numeratorStart) {
        return isIntegerHidden ? getHidden(hasSpaces) : token.text;
      }
      if (index < numeratorEnd) {
        return numeratorDigits[index - numeratorStart];
      }
      if (index < denominatorStart) {
        return token.text;
      }
      return index === denominatorStart
        ? padDenominator(String(denominator), denominatorText)
        : '';
    })
    .join('');

  return { isZero, text };
}

function getFixedFraction(
  value: number,
  denominator: number,
): [number, number] {
  return [Math.round(value * denominator), denominator];
}

/** Closest fraction to a value under 1. */
function getFraction(value: number, maxDenominator: number): [number, number] {
  let fraction: [number, number] = [0, 1];
  let minError = value;

  for (
    let denominator = 1;
    denominator <= Math.min(maxDenominator, MAX_DENOMINATOR) &&
    minError > 1e-10;
    denominator++
  ) {
    const numerator = Math.round(value * denominator);
    const error = Math.abs(value - numerator / denominator);

    if (error < minError) {
      fraction = [numerator, denominator];
      minError = error;
    }
  }
  return fraction;
}

/** Aligned at the left, but for its zeros. */
function padDenominator(denominator: string, placeholders: string): string {
  return placeholders.includes('0')
    ? denominator.padStart(placeholders.length, '0')
    : denominator.padEnd(placeholders.replaceAll('#', '').length);
}
