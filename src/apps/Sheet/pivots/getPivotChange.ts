import { type CellStyle } from '../types/CellStyle';
import { type Position, type Workbook } from '../types/Workbook';
import { findPivot } from './areas';

/** What a pivot table gives to one of its cells, under their own style. */
export function getPivotChange(
  workbook: Workbook,
  sheetId: string,
  position: Position,
): Partial<CellStyle> | undefined {
  const { lines, range, style } = findPivot(workbook, sheetId, position) ?? {};

  if (!style || !lines || !range || position.row < range.top) {
    return undefined;
  }
  const { headerRow, totalRow, wholeTable } = style;
  const line = lines.rows.at(position.row - range.top);

  switch (line?.kind) {
    case 'grand':
      return { ...wholeTable, ...totalRow };
    case 'group':
    case 'total':
      return {
        ...wholeTable,
        ...(line.path.length === 1 && { isBold: true }),
      };
    case 'header':
      return { ...wholeTable, ...headerRow };
    default:
      return wholeTable;
  }
}
