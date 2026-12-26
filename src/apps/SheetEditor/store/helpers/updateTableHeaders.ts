import { updateFormulas } from '../../formulas/helpers/updateFormulas';
import {
  type TableUpdate,
  updateTableReferences,
} from '../../formulas/updateTableReferences';
import { type Sheet, type Table, type Workbook } from '../../types/Workbook';
import {
  type CellChange,
  getCell,
  getSheet,
  getStyleIndex,
  setCells,
  updateSheet,
} from '../utils/cells';
import { isInRange } from '../utils/ranges';

/** The names of the columns of a table have to be the texts of its first row, and the formulas use them. */
export function updateTableHeaders(
  workbook: Workbook,
  previousSheet: Sheet,
): Workbook {
  const sheet = getSheet(workbook, previousSheet.id);
  const changes: CellChange[] = [];
  const updates = new Map<string, TableUpdate>();

  const tables = workbook.tables.map((table) => {
    const { columns, range, sheetId } = table;
    const areHeadersChanged =
      !table.hasNoHeaders &&
      sheetId === sheet.id &&
      sheet.rows.get(range.top)?.cells !==
        previousSheet.rows.get(range.top)?.cells &&
      // A table can hide its headers
      columns.every((name, index) =>
        isHeader(previousSheet, table, index, name),
      ) &&
      !columns.every((name, index) => isHeader(sheet, table, index, name));

    if (!areHeadersChanged) {
      return table;
    }
    const isKept = columns.map((name, index) =>
      isHeader(sheet, table, index, name),
    );
    const usedNames = columns.filter((_, index) => isKept[index]);
    const names = columns.map((previousName, index) => {
      if (isKept[index]) {
        return previousName;
      }
      const position = { column: range.left + index, row: range.top };
      const value = getCell(sheet, position)?.value;
      const text =
        typeof value === 'number' || typeof value === 'string'
          ? String(value)
          : '';
      const name = getUniqueName(text || `Column${index + 1}`, usedNames);

      usedNames.push(name);

      if (value !== name) {
        changes.push({
          cell: { styleIndex: getStyleIndex(sheet, position), value: name },
          position,
        });
      }
      return name;
    });
    updates.set(table.name.toLowerCase(), {
      columns: new Map(
        columns.map((name, index) => [name.toLowerCase(), names[index]]),
      ),
      name: table.name,
    });
    return { ...table, columns: names };
  });

  if (updates.size === 0) {
    return workbook;
  }
  const { names, sheets } = updateSheet(workbook, sheet.id, () =>
    setCells(sheet, changes),
  );

  return {
    ...workbook,
    names: names.map((item) => ({
      ...item,
      formula: updateTableReferences(item.formula, updates),
    })),
    sheets: sheets.map((item) =>
      updateFormulas(item, (formula, position) =>
        updateTableReferences(
          formula,
          updates,
          position &&
            tables.find(
              ({ range, sheetId }) =>
                sheetId === item.id && isInRange(range, position),
            )?.name,
        ),
      ),
    ),
    tables,
  };
}

function getUniqueName(name: string, names: readonly string[]): string {
  const lowerNames = names.map((other) => other.toLowerCase());
  let uniqueName = name;

  for (let count = 2; lowerNames.includes(uniqueName.toLowerCase()); count++) {
    uniqueName = `${name}${count}`;
  }
  return uniqueName;
}

function isHeader(
  sheet: Sheet,
  { range }: Table,
  index: number,
  name: string,
): boolean {
  return (
    getCell(sheet, { column: range.left + index, row: range.top })?.value ===
    name
  );
}
