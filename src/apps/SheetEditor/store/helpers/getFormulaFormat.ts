import { tokenizeFormula } from '../../formulas/tokenizeFormula';
import { type Sheet, type Workbook } from '../../types/Workbook';
import { getStyleIndex } from '../utils/cells';
import { getTopLeft } from '../utils/ranges';

const DATE_FORMATS: Record<string, string | undefined> = {
  DATE: 'mm-dd-yy',
  DATEVALUE: 'mm-dd-yy',
  EDATE: 'mm-dd-yy',
  EOMONTH: 'mm-dd-yy',
  NOW: 'm/d/yy h:mm',
  TIME: 'h:mm',
  TIMEVALUE: 'h:mm',
  TODAY: 'mm-dd-yy',
  WORKDAY: 'mm-dd-yy',
};

/** Functions whose result is of the same kind as what they are given. */
const NEUTRAL_FUNCTIONS = new Set([
  'ABS',
  'AVERAGE',
  'MAX',
  'MEDIAN',
  'MIN',
  'ROUND',
  'ROUNDDOWN',
  'ROUNDUP',
  'SUBTOTAL',
  'SUM',
]);

/** Format of a new formula, which is the one of the first cell it uses if that makes sense. */
export function getFormulaFormat(
  formula: string,
  { sheets, styles }: Workbook,
  sheet: Sheet,
): string {
  const tokens = tokenizeFormula(formula);
  const functions = tokens
    .filter(({ type }) => type === 'function')
    .map(({ text }) => text.toUpperCase());
  const dateFormat = DATE_FORMATS[functions.at(0) ?? ''];

  if (dateFormat !== undefined) {
    return dateFormat;
  }
  const { range, sheetName } =
    tokens.find(({ type }) => type === 'reference') ?? {};

  if (!range || !functions.every((name) => NEUTRAL_FUNCTIONS.has(name))) {
    return 'General';
  }
  const source =
    sheetName === undefined
      ? sheet
      : sheets.find(
          ({ name }) => name.toLowerCase() === sheetName.toLowerCase(),
        );
  const format =
    source && styles[getStyleIndex(source, getTopLeft(range))].format;

  // Neither a duration nor a comparison is a date
  return format === undefined ||
    format === '@' ||
    tokens.some(({ text }) => /^[-&<=>]/.test(text))
    ? 'General'
    : format;
}
