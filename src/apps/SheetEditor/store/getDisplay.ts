import { formatValue } from '../formats/formatValue';
import {
  type Cell,
  type CellValue,
  type Position,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { getValue } from './calculator';
import { getCell, getStyleIndex } from './utils/cells';

export type Display = { color?: string; text: string; value?: CellValue };

const NO_DISPLAY: Display = { text: '' };

const displays = new WeakMap<Cell, Display & { format: string }>();

/** What a cell shows, with fewer decimals in the General format if there is a maximum length. */
export function getDisplay(
  { styles, usesDates1904 }: Workbook,
  sheet: Sheet,
  position: Position,
  format: string = styles[getStyleIndex(sheet, position)].format,
  maxLength?: number,
): Display {
  // A formula can also fill cells that do not exist
  const value = getValue(sheet.id, position);

  if (value === undefined) {
    return NO_DISPLAY;
  }
  if (maxLength !== undefined) {
    return formatValue(value, format, { maxLength, usesDates1904 });
  }
  const cell = getCell(sheet, position);
  const lastDisplay = cell && displays.get(cell);

  if (lastDisplay?.format === format && lastDisplay.value === value) {
    return lastDisplay;
  }
  const display = {
    ...formatValue(value, format, { usesDates1904 }),
    format,
    value,
  };

  if (cell) {
    displays.set(cell, display);
  }
  return display;
}
