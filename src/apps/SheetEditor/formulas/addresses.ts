import { type Position } from '../types/Workbook';

export const COLUMNS_MAX = 16_384;
export const ROWS_MAX = 1_048_576;

const ADDRESS = /^\$?([a-z]{1,3})\$?(\d{1,7})$/i;
// Other names have to be between quotes, like the ones that look like an address. The file may be before.
const PLAIN_SHEET_NAME = /^(?:\[[\p{L}\p{N}_.]+\])?[\p{L}_][\p{L}\p{N}_.]*$/u;
const LOOKS_LIKE_ADDRESS = /^(?:[a-z]{1,3}\d+|r\d*c?\d*|c\d*|true|false)$/i;

/** Such as B3. */
export function getAddress({ column, row }: Position): string {
  return `${getColumnName(column)}${row + 1}`;
}

export function getColumnName(column: number): string {
  let name = '';

  for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  }
  return name;
}

/** Undefined for anything but the address of a single cell, with or without $. */
export function parseAddress(text: string): Position | undefined {
  const match = ADDRESS.exec(text);

  if (!match) {
    return undefined;
  }
  const column = parseColumnName(match[1]);
  const row = Number(match[2]) - 1;

  return column < COLUMNS_MAX && row >= 0 && row < ROWS_MAX
    ? { column, row }
    : undefined;
}

export function parseColumnName(name: string): number {
  let column = 0;

  for (let index = 0; index < name.length; index++) {
    // The last five bits are the rank of the letter, whatever its case
    column = column * 26 + (name.charCodeAt(index) & 31);
  }
  return column - 1;
}

/** Name of a sheet as it is written in a formula, before the exclamation mark. */
export function quoteSheetName(name: string): string {
  return PLAIN_SHEET_NAME.test(name) && !LOOKS_LIKE_ADDRESS.test(name)
    ? name
    : `'${name.replaceAll("'", "''")}'`;
}
