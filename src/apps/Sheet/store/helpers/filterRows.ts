import { formatValue } from '../../formats/formatValue';
import { getDate } from '../../formats/helpers/dateSerial';
import { parseCriterion } from '../../formulas/functions/helpers/criteria';
import { hasWildcard } from '../../formulas/functions/helpers/wildcards';
import {
  type DateGroup,
  type FilterColumns,
  type FilterCriterion,
  type FilterOperator,
} from '../../types/Filter';
import {
  type CellValue,
  type Sheet,
  type SheetFilter,
  type Workbook,
} from '../../types/Workbook';
import { getValue } from '../calculator';
import { getStyleIndex, getUsedRange } from '../utils/cells';
import { isDateFormat, isTimeFormat } from '../utils/isDateFormat';

type ValueTest = (value: CellValue | undefined, format: string) => boolean;

const DAY_SECONDS = 86_400;
const SIGNS: Record<FilterOperator, string> = {
  equal: '=',
  greaterThan: '>',
  greaterThanOrEqual: '>=',
  lessThan: '<',
  lessThanOrEqual: '<=',
  notEqual: '<>',
};

/** Tells whether the rows meet the criteria, apart from the ones of a column if it is given. */
export function createRowTest(
  { styles, usesDates1904 }: Workbook,
  sheet: Sheet,
  { columns, range }: SheetFilter,
  skippedColumn?: number,
): (row: number) => boolean {
  const tests = [...columns].flatMap(([index, { criterion }]) =>
    criterion && index !== skippedColumn
      ? [
          {
            column: range.left + index,
            test: createValueTest(criterion, usesDates1904),
          },
        ]
      : [],
  );

  return (row) =>
    tests.every(({ column, test }) => {
      const position = { column, row };

      return test(
        getValue(sheet.id, position),
        styles[getStyleIndex(sheet, position)].format,
      );
    });
}

/** Tells whether the cells meet a criterion. They do when it is not known. */
export function createValueTest(
  criterion: FilterCriterion,
  usesDates1904: boolean,
): ValueTest {
  if (criterion.type === 'unknown') {
    return () => true;
  }
  if (criterion.type === 'comparisons') {
    const tests = criterion.comparisons.map(({ operator, value }) => {
      const isEquality = operator === 'equal' || operator === 'notEqual';
      const { isMet } = parseCriterion(
        SIGNS[operator] + (value.trim() && value),
        usesDates1904,
      );
      const isPattern = isEquality && hasWildcard(value);

      return (cellValue: CellValue | undefined, format: string) =>
        isMet(
          isPattern && cellValue !== undefined
            ? formatValue(cellValue, format, { usesDates1904 }).text
            : cellValue === ''
              ? undefined
              : cellValue,
        );
    });

    return (value, format) =>
      criterion.needsAll
        ? tests.every((test) => test(value, format))
        : tests.some((test) => test(value, format));
  }
  const texts = new Set(criterion.texts.map(normalize));

  return (value, format) => {
    if (value === undefined || value === '') {
      return criterion.hasBlanks;
    }
    const date = getDateGroup(value, format, usesDates1904);

    return (
      (date !== undefined &&
        criterion.dates.some((group) =>
          Object.entries(group).every(
            ([part, number]) => number === date[part as keyof DateGroup],
          ),
        )) ||
      (texts.size > 0 &&
        [undefined, 'en-US'].some((locale) =>
          texts.has(
            normalize(
              formatValue(value, format, { locale, usesDates1904 }).text,
            ),
          ),
        ))
    );
  };
}

/** Hides the rows that do not meet the criteria, and shows the others. */
export function filterRows(
  workbook: Workbook,
  sheet: Sheet,
  { columns, range }: SheetFilter,
  /** The criteria until now. */
  previousColumns: FilterColumns,
): Sheet {
  const isKept = createRowTest(workbook, sheet, { columns, range });
  const wasKept = createRowTest(workbook, sheet, {
    columns: previousColumns,
    range,
  });
  const hasUnknown = columns
    .values()
    .some(({ criterion }) => criterion?.type === 'unknown');
  const bottom = Math.min(range.bottom, getUsedRange(sheet).bottom);
  const rows = new Map(sheet.rows);

  for (let row = range.top + 1; row <= bottom; row++) {
    const { isHidden: wasHidden = false, ...others } = rows.get(row) ?? {
      cells: new Map(),
    };
    const isHidden =
      !isKept(row) ||
      // By a criterion that is not known
      (hasUnknown && wasHidden && wasKept(row));

    if (isHidden !== wasHidden) {
      rows.set(row, { ...others, ...(isHidden && { isHidden }) });
    }
  }
  return { ...sheet, rows };
}

/** The date that a cell shows, with its time only if it shows it too. */
export function getDateGroup(
  value: CellValue,
  format: string,
  usesDates1904: boolean,
): DateGroup | undefined {
  if (
    typeof value !== 'number' ||
    value < 1 ||
    !isDateFormat(format) ||
    isTimeFormat(format)
  ) {
    return undefined;
  }
  const seconds = Math.min(
    Math.round((value % 1) * DAY_SECONDS),
    DAY_SECONDS - 1,
  );

  return {
    ...getDate(Math.floor(value), usesDates1904),
    hour: Math.floor(seconds / 3600),
    minute: Math.floor(seconds / 60) % 60,
    second: seconds % 60,
  };
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}
