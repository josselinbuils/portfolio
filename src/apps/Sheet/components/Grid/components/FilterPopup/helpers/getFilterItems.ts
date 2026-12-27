import { formatValue } from '../../../../../formats/formatValue';
import { getValue } from '../../../../../store/calculator';
import { getDisplay } from '../../../../../store/getDisplay';
import {
  createRowTest,
  createValueTest,
  getDateGroup,
} from '../../../../../store/helpers/filterRows';
import { getStyleIndex, getUsedRange } from '../../../../../store/utils/cells';
import { compareValues } from '../../../../../store/utils/compareValues';
import {
  type DateGroup,
  type FilterCriterion,
} from '../../../../../types/Filter';
import {
  type CellValue,
  type Sheet,
  type SheetFilter,
  type Workbook,
} from '../../../../../types/Workbook';

/** Cells of a column that show the same text. */
export type FilterItem = {
  dates: DateGroup[];
  /** Whether some of their rows meet the current criterion. */
  isChecked: boolean;
  /** Empty for the blank cells. */
  label: string;
  /** In English, as in the files. */
  texts: Set<string>;
  value?: CellValue;
};

/** What the items leave visible. */
export function createCriterion(items: readonly FilterItem[]): FilterCriterion {
  return {
    dates: items.flatMap(({ dates }) => dates),
    hasBlanks: items.some(({ label }) => label === ''),
    texts: items.flatMap(({ texts }) => [...texts]),
    type: 'values',
  };
}

/** Of the rows that the other columns do not hide, in order. */
export function getFilterItems(
  workbook: Workbook,
  sheet: Sheet,
  filter: SheetFilter,
  index: number,
): FilterItem[] {
  const { styles, usesDates1904 } = workbook;
  const { columns, range } = filter;
  const { criterion } = columns.get(index) ?? {};
  const column = range.left + index;
  const bottom = Math.min(range.bottom, getUsedRange(sheet).bottom);
  const isKept = createRowTest(workbook, sheet, filter, index);
  const isMet = criterion && createValueTest(criterion, usesDates1904);
  const items = new Map<string, FilterItem>();
  const dateKeys = new Set<string>();

  for (let row = range.top + 1; row <= bottom; row++) {
    if (!isKept(row)) {
      continue;
    }
    const position = { column, row };
    const { format } = styles[getStyleIndex(sheet, position)];
    const value = getValue(sheet.id, position);
    const label = getDisplay(workbook, sheet, position).text.trim();
    let item = items.get(label);

    if (!item) {
      item = {
        dates: [],
        isChecked: false,
        label,
        texts: new Set(),
        ...(label !== '' && { value }),
      };
      items.set(label, item);
    }
    item.isChecked ||=
      criterion?.type === 'unknown'
        ? !sheet.rows.get(row)?.isHidden
        : (isMet?.(value, format) ?? true);

    if (value === undefined || label === '') {
      continue;
    }
    const date = getDateGroup(value, format, usesDates1904);

    if (date) {
      const { day, month, year } = date;
      const shownDate = /[hs]/i.test(format) ? date : { day, month, year };
      const key = `${label} ${JSON.stringify(shownDate)}`;

      if (!dateKeys.has(key)) {
        dateKeys.add(key);
        item.dates.push(shownDate);
      }
    } else {
      item.texts.add(
        formatValue(value, format, { locale: 'en-US', usesDates1904 }).text,
      );
    }
  }
  return [...items.values()].sort((first, second) =>
    compareValues(first.value, second.value),
  );
}
