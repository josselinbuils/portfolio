import { getPivotChange } from '../pivots/getPivotChange';
import { type CellStyle } from '../types/CellStyle';
import {
  type Position,
  type Sheet,
  type Table,
  type Workbook,
} from '../types/Workbook';
import { type ConditionalLook, getConditionalLook } from './conditionalLooks';
import { getStyleIndex } from './utils/cells';
import { isInRange } from './utils/ranges';

export type Look = ConditionalLook & { style: CellStyle };

/** How a cell looks once its table and the conditional formats have changed its style. */
export function getLook(
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): Look {
  const style = workbook.styles[getStyleIndex(sheet, position)];
  const look = getConditionalLook(workbook, sheet, position);
  const table = workbook.tables.find(
    ({ range, sheetId }) => sheetId === sheet.id && isInRange(range, position),
  );

  const pivotChange = getPivotChange(workbook, sheet.id, position);

  return {
    ...look,
    style:
      table?.style || look.style || pivotChange
        ? {
            ...(table && getTableChange(table, position)),
            ...pivotChange,
            ...style,
            ...look.style,
          }
        : style,
  };
}

/** What a table gives to one of its cells. */
export function getTableChange(
  { hasTotals, range, style = {} }: Table,
  { column, row }: Position,
): Partial<CellStyle> {
  const { borderBottom, borderLeft, borderRight, borderTop, ...whole } =
    style.wholeTable ?? {};
  const { horizontal, vertical } = style;
  const isHeader = style.headerRow !== undefined && row === range.top;
  const isTotal = hasTotals && row === range.bottom;
  const index = row - range.top - (style.headerRow ? 1 : 0);
  const borders = {
    borderBottom: row === range.bottom ? borderBottom : horizontal,
    borderLeft: column === range.left ? borderLeft : vertical,
    borderRight: column === range.right ? borderRight : vertical,
    borderTop: row === range.top ? borderTop : horizontal,
  };

  return {
    ...whole,
    ...borders,
    ...(!isHeader &&
      !isTotal &&
      (index % 2 === 0 ? style.firstRowStripe : style.secondRowStripe)),
    ...(column === range.left && style.firstColumn),
    ...(column === range.right && style.lastColumn),
    ...(isHeader && style.headerRow),
    ...(isTotal && style.totalRow),
  };
}
