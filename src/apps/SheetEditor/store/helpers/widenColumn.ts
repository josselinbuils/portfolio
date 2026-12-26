import { type Position, type Workbook } from '../../types/Workbook';
import { getValue } from '../calculator';
import { getContentWidth } from '../geometry';
import { getSheet, getStyleIndex, updateSheet } from '../utils/cells';
import { findMerge } from '../utils/ranges';

/** Makes enough room for a number that cannot be shown with fewer digits. */
export function widenColumn(
  workbook: Workbook,
  sheetId: string,
  position: Position,
): Workbook {
  const sheet = getSheet(workbook, sheetId);
  const column = sheet.columns.get(position.column) ?? {};
  const { format } = workbook.styles[getStyleIndex(sheet, position)];
  const { width: previousWidth = sheet.defaultColumnWidth } = column;

  if (
    format === 'General' ||
    typeof getValue(sheetId, position) !== 'number' ||
    findMerge(sheet.merges, position)
  ) {
    return workbook;
  }
  const width = getContentWidth(workbook, sheet, position);

  return width <= previousWidth
    ? workbook
    : updateSheet(workbook, sheetId, () => ({
        ...sheet,
        columns: new Map(sheet.columns).set(position.column, {
          ...column,
          width,
        }),
      }));
}
