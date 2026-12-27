import { getAddress } from '../../formulas/addresses';
import {
  type Cell,
  type CellValue,
  type Position,
  type Row,
  type Sheet,
  type StructureChange,
} from '../../types/Workbook';
import { getOldIndex } from './changes';
import { writeFormula } from './fileFormulas';
import { getRangeAddress, isSameArrayRange } from './ranges';
import {
  type RawCell,
  type RawElement,
  type RawRow,
  scanChildren,
  scanRows,
} from './sheetData';
import { toRowHeight } from './units';
import { type StyleWriter } from './writeStyles';
import { encodeText, serialize, type XmlNode } from './xml';

export type RowsWriting = {
  changes: readonly StructureChange[];
  /** Current value of a cell, calculated for a formula. */
  getCurrentValue: (cell: Cell, position: Position) => CellValue | undefined;
  /** Index of the metadata that lets a formula fill any number of cells. */
  getDynamicIndex: (position: Position) => number | undefined;
  /** Table around a cell. */
  getTableName: (position: Position) => string | undefined;
  oldSheet: Sheet;
  sheet: Sheet;
  styles: StyleWriter;
};

type Attributes = Map<string, number | string | undefined>;

/** Errors of the format, the other ones only exist in recent versions. */
const ERRORS = [
  '#DIV/0!',
  '#GETTING_DATA',
  '#N/A',
  '#NAME?',
  '#NULL!',
  '#NUM!',
  '#REF!',
  '#VALUE!',
];
const MAX_TEXT_LENGTH = 32_767;

export function isSameValue(
  a: CellValue | undefined,
  b: CellValue | undefined,
): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    // The files keep up to 17 digits, of which 15 have a meaning.
    return a === b || a.toPrecision(15) === b.toPrecision(15);
  }
  if (typeof a === 'object' && typeof b === 'object') {
    return a.error === b.error;
  }
  return a === b;
}

/** New content of the element that holds the rows, or undefined if nothing changed. */
export function writeRows(
  sheetData: XmlNode,
  {
    changes,
    getCurrentValue,
    getDynamicIndex,
    getTableName,
    oldSheet,
    sheet,
    styles,
  }: RowsWriting,
): string | undefined {
  const { prefix, source } = sheetData;
  const rawRows = new Map(scanRows(sheetData).map((row) => [row.index, row]));
  const changedGroups = findChangedGroups();
  const pieces: string[] = [];
  let hasChanged = sheet.rows.size !== rawRows.size;
  let hasChangedCells = false;

  /** Shared formulas whose first cell, which holds the text of the others, is not the same. */
  function findChangedGroups(): Set<string> {
    const groups = new Set<string>();

    if (!/["']shared["']/.test(source)) {
      return groups;
    }

    rawRows.forEach(({ cells, index: row }) => {
      cells.forEach((raw) => {
        const formula = getRawFormula(raw);
        const group = formula?.attributes.get('si');

        if (
          group !== undefined &&
          (changes.length > 0 ||
            (formula?.attributes.has('ref') &&
              sheet.rows.get(row)?.cells.get(raw.index)?.formula !==
                oldSheet.rows.get(row)?.cells.get(raw.index)?.formula))
        ) {
          groups.add(group);
        }
      });
    });
    return groups;
  }

  /** Undefined for a cell without formula. */
  function getRawFormula(raw: RawCell): RawElement | undefined {
    const children = scanChildren(source, raw);

    return children.find(({ name }) => name === 'f');
  }

  function writeContent(
    cell: Cell,
    position: Position,
    value: CellValue | undefined,
    rawFormula: string | undefined,
  ): { content: string; type?: string } {
    const formula =
      rawFormula ??
      (cell.formula === undefined
        ? ''
        : serialize(
            `${prefix}f`,
            cell.arrayRange
              ? [
                  ['t', 'array'],
                  ['ref', getRangeAddress(cell.arrayRange)],
                ]
              : [],
            encodeText(
              writeFormula(cell.formula, {
                isArray: cell.arrayRange !== undefined,
                tableName: getTableName(position),
              }),
            ),
          ));

    if (value === undefined) {
      return { content: formula };
    }
    if (typeof value === 'string' && formula === '') {
      if (value.length > MAX_TEXT_LENGTH) {
        throw new Error(
          `The text of ${getAddress(position)} in ${sheet.name} is longer than the ${MAX_TEXT_LENGTH} characters that a file can hold.`,
        );
      }
      const space = /^\s|\s$|\n/.test(value) ? ' xml:space="preserve"' : '';

      return {
        content: `<${prefix}is><${prefix}t${space}>${encodeText(value)}</${prefix}t></${prefix}is>`,
        type: 'inlineStr',
      };
    }
    const [text, type] = getFileValue(value);

    return {
      content: `${formula}<${prefix}v>${text}</${prefix}v>`,
      type,
    };
  }

  function writeCell(
    cell: Cell,
    position: Position,
    raw: RawCell | undefined,
    oldCell: Cell | undefined,
    previousStyleIndex: number,
  ): string {
    const address = getAddress(position);
    const oldAddress = raw?.attributes.get('r');
    const value = getCurrentValue(cell, position);
    const rawFormula =
      raw && oldCell?.formula !== undefined ? getRawFormula(raw) : undefined;
    const isSameFormula =
      oldCell !== undefined &&
      cell.formula === oldCell.formula &&
      isSameArrayRange(cell.arrayRange, oldCell.arrayRange) &&
      !changedGroups.has(rawFormula?.attributes.get('si') ?? '');
    const isSameContent = isSameFormula && isSameValue(value, oldCell.value);
    const isSameStyle = cell.styleIndex === oldCell?.styleIndex;

    if (raw && isSameContent && isSameStyle && oldAddress === address) {
      return source.slice(raw.start, raw.end);
    }
    const attributes: Attributes = new Map([
      ['r', address],
      ...(raw?.attributes ?? []),
    ]);
    attributes.set('r', address);

    if (!isSameStyle) {
      const styleIndex = styles.getIndex(cell.styleIndex, previousStyleIndex);
      attributes.set('s', styleIndex || undefined);
    }
    if (raw && isSameContent) {
      hasChangedCells ||= !isSameStyle || raw.index !== position.column;

      return serialize(
        `${prefix}c`,
        attributes,
        source.slice(raw.contentStart, raw.contentEnd),
      );
    }
    hasChangedCells = true;
    const { content, type } = writeContent(
      cell,
      position,
      value,
      isSameFormula && rawFormula
        ? source.slice(rawFormula.start, rawFormula.end)
        : undefined,
    );
    attributes.set('t', type);
    // They describe the previous value.
    attributes.delete('vm');
    attributes.delete('ph');

    if (cell.arrayRange) {
      attributes.set(
        'cm',
        getDynamicIndex(position) ?? raw?.attributes.get('cm'),
      );
    } else {
      attributes.delete('cm');
    }
    return serialize(`${prefix}c`, attributes, content);
  }

  function writeRow(row: Row, index: number): string {
    const oldIndex = getOldIndex(index, 'row', changes);
    const raw = rawRows.get(oldIndex ?? -1);
    const oldRow = oldSheet.rows.get(oldIndex ?? -1);
    const rawCells = new Map(raw?.cells.map((cell) => [cell.index, cell]));
    let cellCount = 0;
    hasChangedCells = false;

    const cells = [...row.cells]
      .sort(([a], [b]) => a - b)
      .map(([column, cell]) => {
        const oldColumn = getOldIndex(column, 'column', changes) ?? -1;
        const oldCell = oldRow?.cells.get(oldColumn);
        cellCount += oldCell ? 1 : 0;

        return writeCell(
          cell,
          { column, row: index },
          rawCells.get(oldColumn),
          oldCell,
          oldCell?.styleIndex ??
            oldRow?.styleIndex ??
            oldSheet.columns.get(oldColumn)?.styleIndex ??
            0,
        );
      });
    hasChangedCells ||= cellCount !== rawCells.size;
    const attributes = getRowAttributes(row, raw, oldRow, styles);
    const address = String(index + 1);
    const isSame =
      raw?.index === index &&
      !hasChangedCells &&
      isSameAttributes(attributes, raw.attributes);

    if (isSame && raw.attributes.has('r')) {
      return source.slice(raw.start, raw.end);
    }
    // An address that was missing is only written if something else changes.
    hasChanged ||= !isSame;

    if (hasChangedCells) {
      attributes.delete('spans');
    }
    return serialize(
      `${prefix}row`,
      new Map([['r', address], ...attributes]).set('r', address),
      cells.join(''),
    );
  }

  [...sheet.rows]
    .sort(([a], [b]) => a - b)
    .forEach(([index, row]) => {
      pieces.push(writeRow(row, index));
    });

  return hasChanged ? pieces.join('') : undefined;
}

function getFileValue(value: CellValue): [text: string, type?: string] {
  switch (typeof value) {
    case 'boolean':
      return [value ? '1' : '0', 'b'];
    case 'number':
      return Number.isFinite(value) ? [String(value)] : ['#NUM!', 'e'];
    case 'string':
      return [encodeText(value.slice(0, MAX_TEXT_LENGTH)), 'str'];
    default:
      return [ERRORS.includes(value.error) ? value.error : '#VALUE!', 'e'];
  }
}

function getRowAttributes(
  row: Row,
  raw: RawRow | undefined,
  oldRow: Row | undefined,
  styles: StyleWriter,
): Attributes {
  const attributes: Attributes = new Map(raw?.attributes);

  if (row.height !== oldRow?.height) {
    attributes.set('ht', row.height && toRowHeight(row.height));
    attributes.set('customHeight', row.height && 1);
  }
  if ((row.isHidden ?? false) !== (oldRow?.isHidden ?? false)) {
    attributes.set('hidden', row.isHidden ? 1 : undefined);
  }
  if (row.styleIndex !== oldRow?.styleIndex) {
    const styleIndex = styles.getIndex(
      row.styleIndex ?? 0,
      oldRow?.styleIndex ?? 0,
    );

    attributes.set('s', styleIndex || undefined);
    attributes.set('customFormat', styleIndex ? 1 : undefined);
  }
  return attributes;
}

function isSameAttributes(
  attributes: Attributes,
  rawAttributes: ReadonlyMap<string, string>,
): boolean {
  return (
    attributes.size === rawAttributes.size &&
    attributes
      .entries()
      .every(([name, value]) => String(value) === rawAttributes.get(name))
  );
}
