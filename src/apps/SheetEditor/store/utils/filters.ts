import { type Sheet, type Workbook } from '../../types/Workbook';

/** Tells which rows are hidden by a filter, that the subtotals and the edits leave out. */
export function createFilterTest(
  { filter, id, rows }: Sheet,
  tables: Workbook['tables'],
): (row: number) => boolean {
  const ranges = [
    ...(filter?.isActive ? [filter.range] : []),
    ...tables
      .filter(({ isFiltered, sheetId }) => isFiltered && sheetId === id)
      .map(({ range }) => range),
  ];

  return (row) =>
    rows.get(row)?.isHidden === true &&
    ranges.some(({ bottom, top }) => row >= top && row <= bottom);
}
