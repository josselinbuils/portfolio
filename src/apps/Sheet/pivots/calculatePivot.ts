import {
  type PivotCalculation,
  type PivotDefinition,
  type PivotField,
} from '../types/PivotTable';
import { type CellError, type CellValue } from '../types/Workbook';
import { getShownKeys } from './helpers/items';
import { type OpenedSource, type SourceColumn } from './openSource';

/** Group of records that have the same values in the first fields. */
export type PivotNode = {
  /** By their keys. */
  children: Map<string, PivotNode>;
  key: string;
  /** Of a group of rows, by group of columns then by column of the source. */
  totals: Map<PivotNode, Map<string, PivotTotals>>;
};

export type PivotTotals = {
  /** Cells that are not empty. */
  count: number;
  error?: CellError;
  max: number;
  min: number;
  numberCount: number;
  sum: number;
};

/** Groups of all the records that the filters keep. */
export function calculatePivot(
  { columns, filters, rows, values }: PivotDefinition,
  source: OpenedSource,
): { columns: PivotNode; rows: PivotNode } {
  const columnRoot = createNode('');
  const rowRoot = createNode('');
  const columnKeys = readKeys(columns, source);
  const rowKeys = readKeys(rows, source);
  const conditions = [...columns, ...filters, ...rows].flatMap((field) => {
    const column = source.readColumn(field.name);
    const shownKeys = column && getShownKeys(field, column.items);

    return shownKeys ? [{ keys: column.keys, shownKeys }] : [];
  });
  const valueColumns = [
    ...new Set(values.map(({ name }) => source.readColumn(name))),
  ].filter((column) => column !== undefined);

  for (let record = 0; record < source.recordCount; record++) {
    if (
      conditions.some(({ keys, shownKeys }) => !shownKeys.has(keys[record]))
    ) {
      continue;
    }
    const columnNodes = findNodes(columnRoot, columnKeys, record);

    for (const rowNode of findNodes(rowRoot, rowKeys, record)) {
      for (const columnNode of columnNodes) {
        addRecord(rowNode, columnNode, valueColumns, record);
      }
    }
  }
  return { columns: columnRoot, rows: rowRoot };
}

export function getResult(
  { count, error, max, min, numberCount, sum }: PivotTotals,
  calculation: PivotCalculation,
): CellValue | undefined {
  if (calculation === 'count') {
    return count;
  }
  if (error) {
    return error;
  }
  switch (calculation) {
    case 'average':
      return numberCount > 0 ? sum / numberCount : { error: '#DIV/0!' };
    case 'max':
      return numberCount > 0 ? max : 0;
    case 'min':
      return numberCount > 0 ? min : 0;
    default:
      return sum;
  }
}

function addRecord(
  { totals }: PivotNode,
  columnNode: PivotNode,
  valueColumns: readonly SourceColumn[],
  record: number,
): void {
  let columnTotals = totals.get(columnNode);

  if (!columnTotals) {
    columnTotals = new Map(
      valueColumns.map(({ name }) => [name, createTotals()]),
    );
    totals.set(columnNode, columnTotals);
  }
  for (const { name, values } of valueColumns) {
    const value = values[record];
    const sums = columnTotals.get(name);

    if (value === undefined || !sums) {
      continue;
    }
    sums.count++;

    if (typeof value === 'number') {
      sums.max = Math.max(sums.max, value);
      sums.min = Math.min(sums.min, value);
      sums.numberCount++;
      sums.sum += value;
    } else if (typeof value === 'object') {
      sums.error ??= value;
    }
  }
}

function createNode(key: string): PivotNode {
  return { children: new Map(), key, totals: new Map() };
}

function createTotals(): PivotTotals {
  return { count: 0, max: -Infinity, min: Infinity, numberCount: 0, sum: 0 };
}

/** The root, then the node of a record for each field. */
function findNodes(
  root: PivotNode,
  fieldKeys: readonly (readonly string[])[],
  record: number,
): PivotNode[] {
  const nodes = [root];

  for (const keys of fieldKeys) {
    const { children } = nodes[nodes.length - 1];
    const key = keys[record];
    let node = children.get(key);

    if (!node) {
      node = createNode(key);
      children.set(key, node);
    }
    nodes.push(node);
  }
  return nodes;
}

function readKeys(
  fields: readonly PivotField[],
  source: OpenedSource,
): (readonly string[])[] {
  return fields.map(({ name }) => source.readColumn(name)?.keys ?? []);
}
