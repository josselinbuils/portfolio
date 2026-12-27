import { type SheetUpdate, updateFormula } from '../file/helpers/updateFormula';
import { type Position, type Sheet, type Workbook } from '../types/Workbook';
import { removeTableReferences } from './changeStructure';
import { updateFormulas } from './helpers/updateFormulas';

/** Removes a sheet with its tables and its names, and turns the references to them into errors. */
export function removeSheet(workbook: Workbook, sheetId: string): Workbook {
  const { names, sheets, tables } = workbook;
  const index = sheets.findIndex(({ id }) => id === sheetId);

  if (index === -1) {
    return workbook;
  }
  const { name } = sheets[index];
  const updates = new Map<string, SheetUpdate>([
    [`${name}:${name}`.toLowerCase(), { changes: [], name: undefined }],
    [name.toLowerCase(), { changes: [], name: undefined }],
  ]);

  // The references to several sheets, such as Sheet1:Sheet3!A1, start or end at the next one
  sheets.forEach((other, otherIndex) => {
    if (otherIndex !== index) {
      const next = sheets[index + Math.sign(otherIndex - index)];
      const getPair = (first: string, last: string) =>
        next === other ? other.name : `${first}:${last}`;

      updates
        .set(`${name}:${other.name}`.toLowerCase(), {
          changes: [],
          name: getPair(next.name, other.name),
        })
        .set(`${other.name}:${name}`.toLowerCase(), {
          changes: [],
          name: getPair(other.name, next.name),
        });
    }
  });
  const newTables = new Map(
    tables.map((table) => [
      table,
      table.sheetId === sheetId ? undefined : table,
    ]),
  );
  const update = (formula: string, sheet?: Sheet, position?: Position) =>
    removeTableReferences(
      updateFormula(formula, updates),
      newTables,
      sheet,
      position,
    );

  return {
    ...workbook,
    names: names
      .filter((item) => item.sheetId !== sheetId)
      .map((item) => ({ ...item, formula: update(item.formula) })),
    pivots: workbook.pivots?.filter((pivot) => pivot.sheetId !== sheetId),
    sheets: sheets
      .filter(({ id }) => id !== sheetId)
      .map((sheet) =>
        updateFormulas(sheet, (formula, position) =>
          update(formula, sheet, position),
        ),
      ),
    tables: tables.filter((table) => table.sheetId !== sheetId),
  };
}
