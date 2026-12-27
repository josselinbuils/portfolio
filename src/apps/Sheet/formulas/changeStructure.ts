import { getNewIndex, getOldIndex, moveRange } from '../file/helpers/changes';
import { moveAddress } from '../file/helpers/moveXml';
import { updateFormula } from '../file/helpers/updateFormula';
import { getArrayRanges, getUsedRange } from '../store/utils/cells';
import { isInRange, isSingleCell } from '../store/utils/ranges';
import { type FilterColumns } from '../types/Filter';
import { type RangeRule, type RuleUpdater } from '../types/RangeRule';
import {
  type Cell,
  type Position,
  type Range,
  type Row,
  type Sheet,
  type StructureChange,
  type Table,
  type Workbook,
} from '../types/Workbook';
import { COLUMNS_MAX, ROWS_MAX } from './addresses';
import {
  parseTableReference,
  type TableReference,
} from './helpers/parseTableReference';
import { replaceTokens } from './helpers/replaceTokens';
import {
  updateFormulas,
  updateRuleFormulas,
  updateValidationFormulas,
} from './helpers/updateFormulas';
import { moveFormula } from './moveFormula';

type Changes = readonly StructureChange[];

/**
 * Adds rows or columns to a sheet, or removes some, with everything that mentions its cells.
 * Several groups of rows can be removed at once, each one where it is after the previous ones.
 * @throws when it would damage a table or an array formula, or lose cells at the end of the sheet.
 */
export function changeStructure(
  workbook: Workbook,
  change: Changes | StructureChange,
): Workbook {
  const { names, sheets, tables } = workbook;
  const changes = [change].flat();
  const changedSheet = sheets.find(({ id }) => id === changes.at(0)?.sheetId);

  if (!changedSheet) {
    return workbook;
  }
  checkCells(changedSheet, changes);
  const updates = new Map([
    [changedSheet.name.toLowerCase(), { changes, name: changedSheet.name }],
  ]);
  const newTables = new Map(
    tables.map((table) => [
      table,
      table.sheetId === changedSheet.id ? moveTable(table, changes) : table,
    ]),
  );
  const hasLostColumns = tables.some((table) => {
    const columns = newTables.get(table)?.columns;

    return !table.columns.every((column) => columns?.includes(column));
  });

  function update(formula: string, sheet?: Sheet, position?: Position): string {
    const newFormula = updateFormula(formula, updates, sheet?.name);

    return hasLostColumns
      ? removeTableReferences(newFormula, newTables, sheet, position)
      : newFormula;
  }

  return {
    ...workbook,
    names: names.map((name) => ({ ...name, formula: update(name.formula) })),
    sheets: sheets.map((sheet) => {
      const isChanged = sheet === changedSheet;
      const newSheet = updateFormulas(
        isChanged
          ? {
              ...sheet,
              conditionalFormats: moveRangeRules(
                sheet.conditionalFormats,
                changes,
                updateRuleFormulas,
              ),
              validations: moveRangeRules(
                sheet.validations,
                changes,
                updateValidationFormulas,
              ),
            }
          : sheet,
        (formula, position) => update(formula, sheet, position),
      );

      return isChanged
        ? addTableHeaders(moveCells(newSheet, changes), tables, newTables)
        : newSheet;
    }),
    tables: [...newTables.values()].filter((table) => table !== undefined),
  };
}

/** Turns the references to the tables and the columns that are removed into errors. */
export function removeTableReferences(
  formula: string,
  newTables: ReadonlyMap<Table, Table | undefined>,
  sheet?: Sheet,
  position?: Position,
): string {
  const tables = [...newTables.keys()];

  return replaceTokens(formula, ({ text, type }) => {
    if (type !== 'name' && type !== 'table') {
      return undefined;
    }
    const { columns, tableName }: TableReference =
      type === 'name'
        ? { parts: [], tableName: text }
        : parseTableReference(text);
    const table = tables.find(({ name, range, sheetId }) =>
      tableName === undefined
        ? position && sheetId === sheet?.id && isInRange(range, position)
        : name.toLowerCase() === tableName.toLowerCase(),
    );
    const newNames =
      table &&
      newTables.get(table)?.columns.map((column) => column.toLowerCase());

    const isKept =
      newNames &&
      (columns ?? []).every((column) =>
        newNames.includes(column.toLowerCase()),
      );

    return table && !isKept ? '#REF!' : undefined;
  });
}

/** The new columns of a table need a name in its first row. */
function addTableHeaders(
  sheet: Sheet,
  tables: readonly Table[],
  newTables: ReadonlyMap<Table, Table | undefined>,
): Sheet {
  const rows = new Map(sheet.rows);

  for (const table of tables) {
    const { columns = [], hasNoHeaders, range } = newTables.get(table) ?? {};

    columns.forEach((value, index) => {
      if (range && !hasNoHeaders && !table.columns.includes(value)) {
        const row = rows.get(range.top);
        const column = range.left + index;
        rows.set(range.top, {
          ...row,
          cells: new Map(row?.cells).set(column, {
            styleIndex: 0,
            ...row?.cells.get(column),
            value,
          }),
        });
      }
    });
  }
  return { ...sheet, rows };
}

function checkCells(sheet: Sheet, changes: Changes) {
  const [{ axis, count, index, type }] = changes;
  const { bottom, right } = getUsedRange(sheet);
  const last = axis === 'row' ? bottom : right;

  if (type === 'insert' && last >= index && last + count >= getMax(axis)) {
    throw new Error('Cells at the end of the sheet would be lost.');
  }
  if (
    getArrayRanges(sheet).some(
      (range) =>
        !isSingleCell(range) &&
        ![0, getSize(range, axis)].includes(
          getSize(moveRange(range, changes), axis),
        ),
    )
  ) {
    throw new Error('A part of an array formula cannot be changed.');
  }
}

function getMax(axis: StructureChange['axis']): number {
  return axis === 'row' ? ROWS_MAX : COLUMNS_MAX;
}

function getSize(range: Range | undefined, axis: StructureChange['axis']) {
  if (!range) {
    return 0;
  }
  return axis === 'row'
    ? range.bottom - range.top + 1
    : range.right - range.left + 1;
}

/** Only keeps the merges, the comments, the links and the cells that are not removed. */
function moveCells(sheet: Sheet, changes: Changes): Sheet {
  const [{ axis }] = changes;
  const { columns, comments, filter, frozen, links, merges, rows } = sheet;
  const filterRange = filter && moveRange(filter.range, changes);
  const lines = `${axis}s` as const;
  const moveAddresses = (items: ReadonlyMap<string, string>) =>
    new Map(
      [...items].flatMap(([address, item]) => {
        const newAddress = moveAddress(address, changes);

        return newAddress === undefined ? [] : [[newAddress, item]];
      }),
    );

  return {
    ...sheet,
    changes: [...(sheet.changes ?? []), ...changes],
    columns:
      axis === 'column'
        ? moveItems(columns, changes, ({ isHidden, ...column }) => column)
        : columns,
    comments: moveAddresses(comments),
    filter: filterRange && {
      columns: moveFilterColumns(
        filter.columns,
        filter.range,
        filterRange,
        changes,
      ),
      range: filterRange,
    },
    frozen: {
      ...frozen,
      [lines]: changes.reduce((frozenCount, { count, index, type }) => {
        if (index >= frozenCount) {
          return frozenCount;
        }
        return type === 'insert'
          ? frozenCount + count
          : Math.max(frozenCount - count, index);
      }, frozen[lines]),
    },
    links: moveAddresses(links),
    merges: merges
      .flatMap((merge) => moveRange(merge, changes) ?? [])
      .filter((merge) => !isSingleCell(merge)),
    rows: moveRows(rows, changes),
  };
}

function moveFilterColumns(
  columns: FilterColumns,
  range: Range,
  newRange: Range,
  changes: Changes,
): FilterColumns {
  return new Map(
    [...columns].flatMap(([index, column]) => {
      const newColumn = getNewIndex(range.left + index, 'column', changes);

      return newColumn === undefined
        ? []
        : [[newColumn - newRange.left, column]];
    }),
  );
}

/** The new rows and columns look like the previous one. */
function moveItems<T>(
  items: ReadonlyMap<number, T>,
  changes: Changes,
  copy: (item: T) => T | undefined,
): Map<number, T> {
  const [{ axis, count, index, type }] = changes;
  const newItems: [number, T][] = [];
  const previousItem = items.get(index - 1);

  for (const [itemIndex, item] of items) {
    const newIndex = getNewIndex(itemIndex, axis, changes);

    if (newIndex !== undefined && newIndex < getMax(axis)) {
      newItems.push([newIndex, item]);
    }
  }
  if (type === 'insert' && previousItem !== undefined) {
    for (let added = 0; added < count; added++) {
      const item = copy(previousItem);

      if (item !== undefined) {
        newItems.push([index + added, item]);
      }
    }
  }
  return new Map(newItems.sort(([first], [second]) => first - second));
}

function moveRangeRules<R, T extends RangeRule<R>>(
  rules: readonly T[],
  changes: Changes,
  updateRule: RuleUpdater<R>,
): T[] {
  return rules.flatMap((item) => {
    const { ranges, rule } = item;
    const newRanges = ranges.flatMap(
      (range) => moveRange(range, changes) ?? [],
    );

    if (newRanges.length === 0) {
      return [];
    }
    const [{ left, top }] = ranges;
    const [{ left: newLeft, top: newTop }] = newRanges;
    // The formulas are written for the first cell, which may be removed
    const distance = {
      columns: (getOldIndex(newLeft, 'column', changes) ?? left) - left,
      rows: (getOldIndex(newTop, 'row', changes) ?? top) - top,
    };

    return [
      {
        ...item,
        ranges: newRanges,
        rule: updateRule(rule, (formula) => moveFormula(formula, distance)),
      },
    ];
  });
}

function moveRows(rows: Sheet['rows'], changes: Changes): Sheet['rows'] {
  const isColumn = changes[0].axis === 'column';
  const moveArray = (cell: Cell): Cell =>
    cell.arrayRange
      ? { ...cell, arrayRange: moveRange(cell.arrayRange, changes) }
      : cell;
  const copyStyle = ({ styleIndex }: Cell) =>
    styleIndex === 0 ? undefined : { styleIndex };

  const newRows = new Map(
    [...rows].map(([index, row]): [number, Row] => {
      const cells = [...row.cells].map(
        ([column, cell]) => [column, moveArray(cell)] as const,
      );
      const newCells = isColumn
        ? moveItems(new Map(cells), changes, copyStyle)
        : new Map(cells);

      return [index, { ...row, cells: newCells }];
    }),
  );

  return isColumn
    ? newRows
    : moveItems(newRows, changes, ({ cells, isHidden, ...row }) => ({
        ...row,
        cells: new Map(
          [...cells].flatMap(([column, cell]) => {
            const newCell = copyStyle(cell);

            return newCell ? [[column, newCell]] : [];
          }),
        ),
      }));
}

/**
 * Undefined if the whole table is removed.
 * @throws when its headers would be removed without it, or all its other rows.
 */
function moveTable(table: Table, changes: Changes): Table | undefined {
  const { columns, filter, hasNoHeaders, hasTotals, name, range } = table;
  const newRange = moveRange(range, changes);

  if (!newRange) {
    return undefined;
  }
  const isKept = (index: number, axis: StructureChange['axis']) =>
    getNewIndex(index, axis, changes) !== undefined;
  const keepsTotals = hasTotals && isKept(range.bottom, 'row');
  const headerCount = hasNoHeaders ? 0 : 1;

  if (
    (!hasNoHeaders && !isKept(range.top, 'row')) ||
    newRange.bottom - newRange.top < headerCount + (keepsTotals ? 1 : 0)
  ) {
    throw new Error(
      hasNoHeaders
        ? `The table ${name} needs at least one row.`
        : `The table ${name} needs its headers and at least one row under them.`,
    );
  }
  const newColumns = columns.filter((_, index) =>
    isKept(range.left + index, 'column'),
  );

  for (
    let number = 1;
    newColumns.length < newRange.right - newRange.left + 1;
    number++
  ) {
    const column = `Column${number}`;

    if (
      !newColumns.some((other) => other.toLowerCase() === column.toLowerCase())
    ) {
      newColumns.splice(
        changes[0].index - range.left + newColumns.length - columns.length,
        0,
        column,
      );
    }
  }
  return {
    ...table,
    columns: newColumns,
    ...(filter && {
      filter: moveFilterColumns(filter, range, newRange, changes),
    }),
    hasTotals: keepsTotals,
    range: newRange,
  };
}
