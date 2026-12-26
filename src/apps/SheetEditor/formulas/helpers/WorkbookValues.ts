import { isInRange } from '../../store/utils/ranges';
import { type Position, type Table, type Workbook } from '../../types/Workbook';
import { moveFormula } from '../moveFormula';
import { type Expression } from '../parseFormula';
import { parseSafely } from './parseSafely';
import { type TableReference } from './parseTableReference';
import { type ReadTracker, SheetValues } from './SheetValues';
import { UnsupportedError } from './UnsupportedError';
import { type Area, fail } from './values';

/** Stands for the order of the sheets among the names, whose texts cannot be like it. */
export const SHEET_ORDER = ':';

/** What the formulas can mention: the sheets, the names and the tables, whatever their case. */
export class WorkbookValues {
  readonly sheets = new Map<string, SheetValues>();
  readonly tracker: ReadTracker = { hasReadOutdated: false };
  usesDates1904 = false;
  private readonly expressions = new Map<string, Expression | undefined>();
  private names = new Map<string, string>();
  private sheetsByName = new Map<string, SheetValues>();
  private tables = new Map<string, Table>();

  /** Has to be called before the values change. */
  clearCaches(): void {
    this.sheets.forEach((sheet) => sheet.clearCaches());
  }

  /** Rows of a sheet are cut after the last one that is used in any sheet, to keep whole columns alike. */
  clip(area: Area): Area {
    const rowCount = Math.max(
      ...[...this.sheets.values()].map((sheet) => sheet.getUsedRowCount()),
    );

    return { ...area.sheet.clip(area, rowCount), sheet: area.sheet };
  }

  /** Formula of a name, the one of the sheet first. */
  getName(name: string, sheet: SheetValues): string | undefined {
    const key = name.toLowerCase();

    return (
      this.names.get(`${key}!${sheet.sheet.id}`) ?? this.names.get(`${key}!`)
    );
  }

  /** Several ones for a name such as Jan:Mar, none if one of its ends is missing. */
  getSheets(name: string): readonly SheetValues[] {
    const [first, last = first] = name
      .split(':')
      .map((part) => this.sheetsByName.get(part.toLowerCase()));

    if (!first || !last) {
      return [];
    }
    if (first === last) {
      return [first];
    }
    const sheets = [...this.sheetsByName.values()];
    const indexes = [first, last]
      .map((sheet) => sheets.indexOf(sheet))
      .sort((index, otherIndex) => index - otherIndex);

    return sheets.slice(indexes[0], indexes[1] + 1);
  }

  getTable(name: string): Table | undefined {
    return this.tables.get(name.toLowerCase());
  }

  /** Cells of a reference to a table from a cell. */
  getTableArea(
    { columns, parts, tableName }: TableReference,
    sheet: SheetValues,
    { column, row }: Position,
  ): Area {
    const table =
      tableName === undefined
        ? [...this.tables.values()].find(
            ({ range, sheetId }) =>
              sheetId === sheet.sheet.id && isInRange(range, { column, row }),
          )
        : this.getTable(tableName);
    const tableSheet = table && this.sheets.get(table.sheetId);

    if (!table || !tableSheet) {
      return fail('#REF!');
    }
    const { hasNoHeaders, hasTotals, range } = table;
    const dataTop = range.top + (hasNoHeaders ? 0 : 1);
    const dataBottom = range.bottom - (hasTotals ? 1 : 0);
    const rows = (parts.length > 0 ? parts : ['data']).map((part) => {
      switch (part) {
        case 'all':
          return [range.top, range.bottom];
        case 'data':
          return [dataTop, dataBottom];
        case 'headers':
          return hasNoHeaders ? fail('#REF!') : [range.top, range.top];
        case 'this row':
          return row >= dataTop && row <= dataBottom
            ? [row, row]
            : fail('#VALUE!');
        case 'totals':
          return hasTotals ? [range.bottom, range.bottom] : fail('#REF!');
        default:
          throw UnsupportedError.instance;
      }
    });
    const [left, right] = columns?.map((name) => {
      const index = table.columns.findIndex(
        (tableColumn) => tableColumn.toLowerCase() === name.toLowerCase(),
      );

      return index === -1 ? fail('#REF!') : range.left + index;
    }) ?? [range.left, range.right];

    return {
      bottom: Math.max(...rows.map(([, bottom]) => bottom)),
      left: Math.min(left, right),
      right: Math.max(left, right),
      sheet: tableSheet,
      top: Math.min(...rows.map(([top]) => top)),
    };
  }

  getTables(): Table[] {
    return [...this.tables.values()];
  }

  /** The references of the names are written from the first cell of the sheet. */
  parseName(
    formula: string,
    { column, row }: Position,
  ): Expression | undefined {
    const movedFormula = moveFormula(formula, { columns: column, rows: row });

    if (!this.expressions.has(movedFormula)) {
      this.expressions.set(movedFormula, parseSafely(movedFormula));
    }
    return this.expressions.get(movedFormula);
  }

  /** Gives in lowercase the names, the tables and the sheets that are not the same as before. */
  update({ names, sheets, tables, usesDates1904 }: Workbook): Set<string> {
    const { names: previousNames, sheetsByName, tables: previousTables } = this;
    const previousOrder = [...sheetsByName.keys()].join(':');
    const ids = new Set(sheets.map(({ id }) => id));
    this.usesDates1904 = usesDates1904;
    this.names = new Map(
      names.map(({ formula, name, sheetId = '' }) => [
        `${name.toLowerCase()}!${sheetId}`,
        formula,
      ]),
    );
    this.tables = new Map(
      tables.map((table) => [table.name.toLowerCase(), table]),
    );
    this.sheetsByName = new Map();

    for (const id of this.sheets.keys()) {
      if (!ids.has(id)) {
        this.sheets.delete(id);
      }
    }
    for (const sheet of sheets) {
      const values =
        this.sheets.get(sheet.id) ?? new SheetValues(sheet, this.tracker);
      values.sheet = sheet;
      this.sheets.set(sheet.id, values);
      this.sheetsByName.set(sheet.name.toLowerCase(), values);
    }
    const hasNewOrder =
      previousOrder !== [...this.sheetsByName.keys()].join(':');

    return new Set([
      ...(hasNewOrder ? [SHEET_ORDER] : []),
      ...getChangedKeys(previousNames, this.names).map(
        (key) => key.split('!')[0],
      ),
      ...getChangedKeys(sheetsByName, this.sheetsByName),
      ...getChangedKeys(previousTables, this.tables),
    ]);
  }
}

function getChangedKeys<T>(
  previousItems: ReadonlyMap<string, T>,
  items: ReadonlyMap<string, T>,
): string[] {
  return [...previousItems.keys(), ...items.keys()].filter(
    (key) => items.get(key) !== previousItems.get(key),
  );
}
