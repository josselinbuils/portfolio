import { getAddress, parseAddress } from '../../formulas/addresses';
import { moveFormula } from '../../formulas/moveFormula';
import { type StructureChange } from '../../types/Workbook';
import { getNewIndex, getOldIndex, moveRange } from './changes';
import { getRangeAddress, parseRanges } from './ranges';
import { type SheetUpdates, updateFormula } from './updateFormula';
import {
  escapeXml,
  findChild,
  getText,
  getXml,
  mapChildren,
  parseXml,
  serialize,
  type XmlNode,
} from './xml';

/** What the children of an element have to know about it. */
type Context = {
  /** Of the indexes in the children, which start at the first cell of a filter. */
  axis: StructureChange['axis'];
  newStart: number;
  /** Between the first cell of the ranges and the new one, if it was removed. */
  offset: { columns: number; rows: number };
  start: number;
};

const FIRST_CONTEXT: Context = {
  axis: 'column',
  newStart: 0,
  offset: { columns: 0, rows: 0 },
  start: 0,
};

/** Elements written from what the app knows. */
const KNOWN_ELEMENTS = new Set([
  'cols',
  'dimension',
  'mergeCells',
  'sheetData',
]);

/** Elements that cannot be empty. */
const LISTS = new Set([
  'cellWatches',
  'colBreaks',
  'conditionalFormattings',
  'dataValidations',
  'ext',
  'extLst',
  'hyperlinks',
  'ignoredErrors',
  'protectedRanges',
  'rowBreaks',
  'scenario',
  'scenarios',
  'sparklineGroup',
  'sparklineGroups',
  'sparklines',
]);

const AXES: Record<string, StructureChange['axis']> = {
  colBreaks: 'column',
  rowBreaks: 'row',
};
const CELL_ATTRIBUTES = ['activeCell', 'r', 'topLeftCell'];
const FORMULA_ATTRIBUTES = ['location', 'val'];
const FORMULA_ELEMENTS = new Set([
  'calculatedColumnFormula',
  'f',
  'formula',
  'formula1',
  'formula2',
  'totalsRowFormula',
]);
const INDEX_ATTRIBUTES: Record<string, string> = {
  brk: 'id',
  filterColumn: 'colId',
};
const RANGE_ATTRIBUTES = ['ref', 'sqref'];

export function moveAddress(
  address: string,
  changes: readonly StructureChange[],
): string | undefined {
  const position = parseAddress(address);
  const column = getNewIndex(position?.column ?? 0, 'column', changes);
  const row = getNewIndex(position?.row ?? 0, 'row', changes);

  return column === undefined || row === undefined
    ? undefined
    : getAddress({ column, row });
}

/** Without what was at the addresses that were removed. */
export function moveAddresses<T>(
  items: ReadonlyMap<string, T>,
  changes: readonly StructureChange[],
): Map<string, T> {
  return new Map(
    [...items].flatMap(([address, item]): [string, T][] => {
      const newAddress = moveAddress(address, changes);

      return newAddress === undefined ? [] : [[newAddress, item]];
    }),
  );
}

/**
 * Moves the addresses that the app does not know in a sheet or a table, for the
 * changes of its rows and columns and the ones of the other sheets.
 */
export function moveXml(
  source: string,
  sheetName: string,
  updates: SheetUpdates,
): string {
  const { changes = [] } = updates.get(sheetName.toLowerCase()) ?? {};
  const root = parseXml(source, 'sheetData');

  const moveText = (formula: string): string =>
    updateFormula(formula, updates, sheetName);

  /** Undefined if the element is about cells that were removed. */
  const move = (node: XmlNode, context: Context): string | undefined => {
    if (KNOWN_ELEMENTS.has(node.name)) {
      return getXml(node);
    }
    const name = node.prefix + node.name;
    const isText = node.children.length === 0;
    const text = isText ? getText(node) : '';

    // Some extensions put the formula in a child
    if (isText && FORMULA_ELEMENTS.has(node.name)) {
      return serialize(
        name,
        node.attributes,
        escapeXml(moveText(moveFormula(text, context.offset))),
      );
    }
    if (node.name === 'sqref') {
      return serialize(name, node.attributes, moveRanges(text, changes));
    }
    const attributes = moveAttributes(node, context, changes, moveText);
    const ranges =
      node.attributes.get('sqref') ?? getText(findChild(node, 'sqref'));

    if (!attributes || (ranges !== '' && moveRanges(ranges, changes) === '')) {
      return undefined;
    }
    const childContext = getContext(node, ranges, context, changes);
    let count = 0;
    const content = mapChildren(node, (child) => {
      const childXml = move(child, childContext);
      count += childXml === undefined ? 0 : 1;

      return childXml;
    });

    if (count < node.children.length) {
      if (count === 0 && LISTS.has(node.name)) {
        return undefined;
      }
      ['count', 'manualBreakCount']
        .filter((key) => attributes.has(key))
        .forEach((key) => attributes.set(key, String(count)));
    }
    return serialize(name, attributes, content);
  };

  const content = mapChildren(root, (child) => move(child, FIRST_CONTEXT));

  return (
    source.slice(0, root.contentStart) + content + source.slice(root.contentEnd)
  );
}

function getContext(
  node: XmlNode,
  ranges: string,
  context: Context,
  changes: readonly StructureChange[],
): Context {
  if (node.name === 'autoFilter') {
    const ref = node.attributes.get('ref') ?? '';

    return {
      ...context,
      newStart: parseRanges(moveRanges(ref, changes))[0].left,
      start: parseRanges(ref)[0].left,
    };
  }
  if (ranges === '') {
    return { ...context, axis: AXES[node.name] ?? context.axis };
  }
  const first = parseRanges(ranges).at(0);
  const newFirst = parseRanges(moveRanges(ranges, changes)).at(0);

  if (!first || !newFirst) {
    return context;
  }

  return {
    ...context,
    offset: {
      columns:
        (getOldIndex(newFirst.left, 'column', changes) ?? first.left) -
        first.left,
      rows:
        (getOldIndex(newFirst.top, 'row', changes) ?? first.top) - first.top,
    },
  };
}

function moveAttributes(
  node: XmlNode,
  { axis, newStart, start }: Context,
  changes: readonly StructureChange[],
  moveText: (formula: string) => string,
): Map<string, string> | undefined {
  const attributes = new Map(node.attributes);

  for (const [name, value] of node.attributes) {
    if (RANGE_ATTRIBUTES.includes(name)) {
      const ranges = moveRanges(value, changes);

      if (ranges === '') {
        return node.name === 'selection' ? new Map() : undefined;
      }
      attributes.set(name, ranges);
    } else if (CELL_ATTRIBUTES.includes(name)) {
      const address = moveAddress(value, changes);

      if (address !== undefined) {
        attributes.set(name, address);
      } else if (name === 'r') {
        return undefined;
      } else {
        attributes.delete(name);
      }
    } else if (FORMULA_ATTRIBUTES.includes(name)) {
      attributes.set(name, moveText(value));
    } else if (name === INDEX_ATTRIBUTES[node.name]) {
      const index = getNewIndex(start + Number(value), axis, changes);

      if (index === undefined) {
        return undefined;
      }
      attributes.set(name, String(index - newStart));
    }
  }
  return attributes;
}

function moveRanges(text: string, changes: readonly StructureChange[]): string {
  const ranges = parseRanges(text);

  // An unknown address is kept, such as #REF!.
  return changes.length === 0 || ranges.length === 0
    ? text
    : ranges
        .flatMap((range) => moveRange(range, changes) ?? [])
        .map(getRangeAddress)
        .join(' ');
}
