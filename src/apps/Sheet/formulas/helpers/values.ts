import { getLocale } from '../../formats/helpers/getLocale';
import { parseInput } from '../../formats/parseInput';
import {
  type CellError,
  type CellValue,
  type Range,
} from '../../types/Workbook';
import { type SheetValues } from './SheetValues';

export type Area = Range & { sheet: SheetValues };

/** Rows of values, at least one, all with the same length. */
export type Matrix = Scalar[][];

/** Undefined for an empty cell. */
export type Scalar = CellValue | undefined;

export type Value = Matrix | Reference | Scalar;

/** Thrown to stop at the first error, the instances are shared to be fast. */
export class FormulaError extends Error {
  private static readonly instances = new Map<string, FormulaError>();

  readonly value: CellError;

  private constructor(error: string) {
    super(error);
    this.value = { error };
  }

  static get(error: string): FormulaError {
    let instance = FormulaError.instances.get(error);

    if (!instance) {
      instance = new FormulaError(error);
      FormulaError.instances.set(error, instance);
    }
    return instance;
  }
}

/** Cells, whose values are only read when they are needed. */
export class Reference {
  readonly areas: readonly Area[];

  /** The only area, as most functions refuse several ones. */
  get area(): Area {
    if (this.areas.length > 1) {
      fail('#VALUE!');
    }
    return this.areas[0];
  }

  constructor(...areas: readonly Area[]) {
    this.areas = areas;
  }
}

const NUMBER = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i;
/** More digits than that are written with an exponent. */
const TEXT_DIGITS_MAX = 20;
export const TEXT_LENGTH_MAX = 32_767;

const { compare: compareTexts } = new Intl.Collator('en', {
  sensitivity: 'accent',
});

/** Order of the values: numbers, texts, booleans, errors. Empty cells are like 0, an empty text or FALSE. */
export function compare(left: Scalar, right: Scalar): number {
  const first = left ?? getEmptyValue(right);
  const second = right ?? getEmptyValue(left);

  if (typeof first === 'number' && typeof second === 'number') {
    return isClose(first, second) ? 0 : first - second;
  }
  if (typeof first === 'string' && typeof second === 'string') {
    const [text, otherText] = [first.toLowerCase(), second.toLowerCase()];

    // Only the case does not count, unlike the difference between m² and m2
    return text === otherText
      ? 0
      : compareTexts(text, otherText) || (text < otherText ? -1 : 1);
  }
  return typeof first === 'boolean' && typeof second === 'boolean'
    ? Number(first) - Number(second)
    : getRank(first) - getRank(second);
}

export function fail(error: string): never {
  throw FormulaError.get(error);
}

/** Order of the types: number, text, boolean, error, nothing. */
export function getRank(value: Scalar): number {
  switch (typeof value) {
    case 'boolean':
      return 2;
    case 'number':
      return 0;
    case 'object':
      return 3;
    case 'string':
      return 1;
    default:
      return 4;
  }
}

export function isError(value: Value): value is CellError {
  return typeof value === 'object' && 'error' in value;
}

export function isMatrix(value: Value): value is Matrix {
  return Array.isArray(value);
}

/** Text of a number that has nothing special, such as a date or a percentage. */
export function isPlainNumber(text: string): boolean {
  return NUMBER.test(text);
}

/** As a cell cannot have a longer text. */
export function limitText(text: string): string {
  return text.length > TEXT_LENGTH_MAX ? fail('#VALUE!') : text;
}

/** In the language of the visitor, as in the other apps. */
export function parseNumber(
  text: string,
  usesDates1904: boolean,
): number | undefined {
  if (isPlainNumber(text)) {
    return Number(text);
  }
  if (!/\d/.test(text)) {
    return undefined;
  }
  const { value } = parseInput(text.trim(), { usesDates1904 });

  return typeof value === 'number' ? value : undefined;
}

export function toBoolean(value: Scalar): boolean {
  if (typeof value === 'string') {
    const text = value.toUpperCase();

    return text === 'TRUE' || (text === 'FALSE' ? false : fail('#VALUE!'));
  }
  return isError(value) ? fail(value.error) : Boolean(value);
}

export function toNumber(value: Scalar, usesDates1904: boolean): number {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    return parseNumber(value, usesDates1904) ?? fail('#VALUE!');
  }
  return isError(value) ? fail(value.error) : Number(value ?? 0);
}

export function toText(value: Scalar): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return toNumberText(value).replace('.', getLocale().decimal);
  }
  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE';
  }
  return value ? fail(value.error) : '';
}

function getEmptyValue(other: Scalar): CellValue {
  if (typeof other === 'string') {
    return '';
  }
  return typeof other === 'boolean' ? false : 0;
}

/** Whether two numbers have the same first 15 digits, the only ones that Excel compares. */
function isClose(first: number, second: number): boolean {
  return (
    first === second ||
    (Math.abs(first - second) < Math.abs(first) * 1e-14 &&
      first.toPrecision(15) === second.toPrecision(15))
  );
}

function toNumberText(value: number): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) {
    return String(value);
  }
  const [mantissa, exponentText] = Math.abs(value).toExponential(14).split('e');
  const digits = mantissa.replace('.', '').replace(/0+$/, '');
  const exponent = Number(exponentText);
  const sign = value < 0 ? '-' : '';

  if (
    exponent >= 0
      ? exponent < TEXT_DIGITS_MAX
      : digits.length - exponent < TEXT_DIGITS_MAX
  ) {
    if (exponent < 0) {
      return `${sign}0.${'0'.repeat(-exponent - 1)}${digits}`;
    }
    const integer = digits.slice(0, exponent + 1).padEnd(exponent + 1, '0');
    const decimals = digits.slice(exponent + 1);

    return `${sign}${integer}${decimals && `.${decimals}`}`;
  }
  return `${sign}${digits[0]}${digits.length > 1 ? `.${digits.slice(1)}` : ''}E${
    exponent < 0 ? '-' : '+'
  }${String(Math.abs(exponent)).padStart(2, '0')}`;
}
