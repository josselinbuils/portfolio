import { DATE_FORMAT, formatValue } from '../formats/formatValue';
import { parseInput } from '../formats/parseInput';
import { compare } from '../formulas/helpers/values';
import { moveFormula } from '../formulas/moveFormula';
import { type ComparisonOperator } from '../types/ConditionalFormat';
import { type Validation, type ValidationType } from '../types/Validation';
import {
  type CellValue,
  type Position,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { evaluate, getAreas, getValue } from './calculator';
import { getDisplay } from './getDisplay';
import { getSheet, getStyleIndex, getUsedRange } from './utils/cells';
import { readListTexts } from './utils/listTexts';
import { intersectRanges, isInRange } from './utils/ranges';

export type ListItem = { format?: string; text: string; value?: CellValue };

/** More would be slow to look for. */
const ITEMS_MAX = 5000;

/** The two limits are only there for the operators about an interval. */
const OPERATORS: Record<
  ComparisonOperator,
  {
    isMet: (value: number, first: number, second: number) => boolean;
    label: string;
  }
> = {
  between: {
    isMet: (value, first, second) => value >= first && value <= second,
    label: 'between',
  },
  equal: { isMet: (value, first) => value === first, label: 'equal to' },
  greaterThan: {
    isMet: (value, first) => value > first,
    label: 'greater than',
  },
  greaterThanOrEqual: {
    isMet: (value, first) => value >= first,
    label: 'of at least',
  },
  lessThan: { isMet: (value, first) => value < first, label: 'less than' },
  lessThanOrEqual: {
    isMet: (value, first) => value <= first,
    label: 'of at most',
  },
  notBetween: {
    isMet: (value, first, second) => value < first || value > second,
    label: 'not between',
  },
  notEqual: {
    isMet: (value, first) => value !== first,
    label: 'different from',
  },
};
/** What the types compare, with the format of their limits. */
const SUBJECTS: Partial<
  Record<ValidationType, { format: string; label: string }>
> = {
  date: { format: DATE_FORMAT, label: 'a date' },
  decimal: { format: 'General', label: 'a number' },
  textLength: { format: 'General', label: 'a text with a length' },
  time: { format: 'h:mm:ss', label: 'a time' },
  whole: { format: 'General', label: 'a whole number' },
};

/** Item that is written as a text, whatever its case. */
export function findListItem(
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
  text: string,
): ListItem | undefined {
  const items = getListItems(workbook, sheet, position) ?? [];
  const lowerText = text.trim().toLowerCase();

  return (
    items.find((item) => item.text === text) ??
    items.find((item) => item.text.toLowerCase() === lowerText)
  );
}

/** Values that a cell offers, nothing if it has no list or if the app cannot find them. */
export function getListItems(
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): ListItem[] | undefined {
  const validation = getValidation(sheet, position);

  if (validation?.rule.type !== 'list') {
    return undefined;
  }
  const [formula = ''] = validation.rule.formulas;
  const texts = readListTexts(formula);

  if (texts) {
    return texts.map((text) => ({ ...parseInput(text, workbook), text }));
  }
  const items: ListItem[] = [];
  const areas = getAreas(
    getFormulaAt(validation, formula, position),
    sheet.id,
    position,
  );

  for (const { range, sheetId } of areas ?? []) {
    const areaSheet = getSheet(workbook, sheetId);
    const { bottom, right } = getUsedRange(areaSheet);
    // Whole columns are empty after the last cells
    const shown = intersectRanges(range, { bottom, left: 0, right, top: 0 });

    for (
      let row = shown?.top ?? 0;
      row <= (shown?.bottom ?? -1) && items.length < ITEMS_MAX;
      row++
    ) {
      for (let { left: column } = range; column <= right; column++) {
        const cell = { column, row };
        const { text, value } = getDisplay(workbook, areaSheet, cell);

        if (column <= range.right && text !== '') {
          const { format } = workbook.styles[getStyleIndex(areaSheet, cell)];
          items.push({ format, text, value });
        }
      }
    }
  }
  return areas && items;
}

/** Why a cell cannot have its value, which has to be calculated. */
export function getMistake(
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): string | undefined {
  const validation = getValidation(sheet, position);
  const value = getValue(sheet.id, position);

  if (
    !validation?.rule.isStrict ||
    value === undefined ||
    value === '' ||
    typeof value === 'object'
  ) {
    return undefined;
  }
  const { error, formulas, operator, type } = validation.rule;
  const limits = formulas.map((formula) =>
    type === 'list'
      ? undefined
      : evaluate(
          getFormulaAt(validation, formula, position),
          sheet.id,
          position,
        ),
  );
  const subject = SUBJECTS[type];

  if (type === 'list') {
    const items = getListItems(workbook, sheet, position);

    return !items || items.some((item) => compare(item.value, value) === 0)
      ? undefined
      : (error ?? 'Choose one of the values of the list.');
  }
  if (type === 'custom') {
    const [result] = limits;

    return result === undefined || (typeof result !== 'object' && result)
      ? undefined
      : (error ?? 'This cell does not accept this value.');
  }
  if (!subject || limits.some((limit) => typeof limit !== 'number')) {
    return undefined;
  }
  const number = type === 'textLength' ? String(value).length : value;
  const [first, second] = limits as number[];
  const { isMet, label } = OPERATORS[operator];

  return typeof number === 'number' &&
    (type !== 'whole' || Number.isInteger(number)) &&
    isMet(number, first, second)
    ? undefined
    : (error ??
        `Type ${subject.label} ${label} ${limits
          .map((limit) => formatValue(limit, subject.format, workbook).text)
          .join(' and ')}.`);
}

/** The one that says what can be typed in a cell. */
export function getValidation(
  { validations }: Sheet,
  position: Position,
): undefined | Validation {
  return validations.find(({ ranges }) =>
    ranges.some((range) => isInRange(range, position)),
  );
}

/** The formula written for the first cell, as if it were for another one. */
function getFormulaAt(
  { ranges: [{ left, top }] }: Validation,
  formula: string,
  { column, row }: Position,
): string {
  return moveFormula(formula, { columns: column - left, rows: row - top });
}
