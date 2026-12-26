import { COLUMNS_MAX, ROWS_MAX } from '../../formulas/addresses';
import {
  decodeText,
  findTagEnd,
  parseAttributes,
  unescapeXml,
  type XmlNode,
} from './xml';
import { createDamagedError } from './zip';

/** A cell, with its position in the source. */
export type RawCell = RawElement & {
  /** Column of the cell, starting at 0. */
  index: number;
};

export type RawElement = {
  attributes: ReadonlyMap<string, string>;
  contentEnd: number;
  contentStart: number;
  end: number;
  /** Without its prefix. */
  name: string;
  start: number;
};

export type RawRow = RawElement & { cells: RawCell[]; index: number };

const SLASH = 47;
const SPACE = 32;
const TAG_END = 62;
const LETTER = 64;

export function getContent(source: string, element: RawElement): string {
  return unescapeXml(source.slice(element.contentStart, element.contentEnd));
}

/** Of a string that can have several styles. */
export function readRichText(source: string, element: RawElement): string {
  return scanChildren(source, element)
    .map((child) => {
      if (child.name === 't') {
        return decodeText(getContent(source, child));
      }
      return child.name === 'r' ? readRichText(source, child) : '';
    })
    .join('');
}

export function scanChildren(
  source: string,
  { contentEnd, contentStart }: Pick<RawElement, 'contentEnd' | 'contentStart'>,
): RawElement[] {
  const children: RawElement[] = [];
  let position = contentStart;

  while (position < contentEnd) {
    const start = source.indexOf('<', position);

    if (start === -1 || start >= contentEnd) {
      break;
    }
    let nameEnd = start + 1;

    while (!isAfterName(source.charCodeAt(nameEnd))) {
      nameEnd++;
    }
    const child = scanElement(source, start, nameEnd);
    children.push(child);
    position = child.end;
  }
  return children;
}

/** The rows and cells without address follow the previous one. */
export function scanRows(
  { contentEnd, contentStart, prefix, source }: XmlNode,
  onCells?: (count: number) => void,
): RawRow[] {
  const rowTag = `<${prefix}row`;
  const cellTag = `<${prefix}c`;
  const rows: RawRow[] = [];
  let rowStart = findTag(source, rowTag, contentStart, contentEnd);
  let previousRow = -1;

  while (rowStart !== -1) {
    const row = scanElement(source, rowStart, rowStart + rowTag.length);
    const address = row.attributes.get('r');
    const index = address ? Number(address) - 1 : previousRow + 1;
    const cells: RawCell[] = [];
    let cellStart = findTag(source, cellTag, row.contentStart, row.contentEnd);
    let previousColumn = -1;

    while (cellStart !== -1) {
      const cell = scanElement(source, cellStart, cellStart + cellTag.length);
      const cellAddress = cell.attributes.get('r');
      const column = cellAddress ? getColumn(cellAddress) : previousColumn + 1;

      if (!(column >= 0 && column < COLUMNS_MAX)) {
        throw createDamagedError();
      }
      cells.push({ ...cell, index: column });
      previousColumn = column;
      cellStart = findTag(source, cellTag, cell.end, row.contentEnd);
    }
    if (!(index >= 0 && index < ROWS_MAX)) {
      throw createDamagedError();
    }
    onCells?.(cells.length);
    rows.push({ ...row, cells, index });
    previousRow = index;
    rowStart = findTag(source, rowTag, row.end, contentEnd);
  }
  return rows;
}

function findTag(
  source: string,
  tag: string,
  start: number,
  end: number,
): number {
  let position = start;

  while (position < end) {
    position = source.indexOf(tag, position);

    if (position === -1 || position >= end) {
      return -1;
    }
    if (isAfterName(source.charCodeAt(position + tag.length))) {
      return position;
    }
    position += tag.length;
  }
  return -1;
}

/** Of an address such as B3. */
function getColumn(address: string): number {
  let column = 0;

  for (let index = 0; index < address.length; index++) {
    const code = address.charCodeAt(index);

    if (code <= LETTER) {
      break;
    }
    // Lower case letters are accepted.
    column = column * 26 + (code & 31);
  }
  return column - 1;
}

function isAfterName(code: number): boolean {
  // The code is not a number after the end of the source.
  return !(code > SPACE) || code === SLASH || code === TAG_END;
}

function scanElement(
  source: string,
  start: number,
  nameEnd: number,
): RawElement {
  const tagEnd = findTagEnd(source, nameEnd);
  const isEmpty = source.charCodeAt(tagEnd - 1) === SLASH;
  const contentStart = tagEnd + 1;
  const fullName = source.slice(start + 1, nameEnd);
  const contentEnd = isEmpty
    ? contentStart
    : findTag(source, `</${fullName}`, contentStart, source.length);

  if (contentEnd === -1) {
    throw createDamagedError();
  }
  return {
    attributes: parseAttributes(source, nameEnd, isEmpty ? tagEnd - 1 : tagEnd),
    contentEnd,
    contentStart,
    end: isEmpty ? contentStart : source.indexOf('>', contentEnd) + 1,
    name: fullName.slice(fullName.indexOf(':') + 1),
    start,
  };
}
