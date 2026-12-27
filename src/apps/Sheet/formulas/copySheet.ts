import {
  type SheetUpdates,
  updateFormula,
} from '../file/helpers/updateFormula';
import { type Sheet, type Workbook } from '../types/Workbook';
import { parseAddress } from './addresses';
import { updateFormulas } from './helpers/updateFormulas';
import { updateTableReferences } from './updateTableReferences';

/** Adds a copy of a sheet after it, with its own tables and names. */
export function copySheet(
  workbook: Workbook,
  sheet: Sheet,
  { id, name }: Pick<Sheet, 'id' | 'name'>,
): Workbook {
  const { names, pivots = [], sheets, tables } = workbook;
  const usedNames = new Set(
    [...names, ...tables].map((item) => item.name.toLowerCase()),
  );
  const newTables = tables
    .filter(({ sheetId }) => sheetId === sheet.id)
    .map((table) => ({
      name: table.name.toLowerCase(),
      table: {
        ...table,
        name: getFreeName(table.name, usedNames),
        sheetId: id,
      },
    }));
  const sheetUpdates: SheetUpdates = new Map([
    [sheet.name.toLowerCase(), { changes: [], name }],
  ]);
  const tableUpdates = new Map(
    newTables.map((item) => [
      item.name,
      { columns: new Map<string, string>(), name: item.table.name },
    ]),
  );
  const update = (formula: string): string =>
    updateTableReferences(updateFormula(formula, sheetUpdates), tableUpdates);

  return {
    ...workbook,
    names: [
      ...names,
      ...names
        .filter(({ sheetId }) => sheetId === sheet.id)
        .map((item) => ({
          ...item,
          formula: update(item.formula),
          sheetId: id,
        })),
    ],
    pivots: [
      ...pivots,
      ...pivots
        .filter(({ sheetId }) => sheetId === sheet.id)
        .map((pivot) => ({ ...pivot, sheetId: id })),
    ],
    sheets: sheets.toSpliced(sheets.indexOf(sheet) + 1, 0, {
      ...updateFormulas(sheet, update),
      id,
      name,
      originId: sheet.originId ?? sheet.id,
    }),
    tables: [...tables, ...newTables.map(({ table }) => table)],
  };
}

/** Such as Table2 after Table1, or Tax_2 after Tax, as Tax2 is a cell. */
function getFreeName(name: string, usedNames: Set<string>): string {
  const [, letters, digits] = /^(.*?)(\d*)$/s.exec(name) ?? ['', name, ''];
  const start = parseAddress(`${letters}1`) ? `${letters}_` : letters;
  let number = Number(digits || 1);
  let freeName: string;

  do {
    freeName = `${start}${++number}`;
  } while (usedNames.has(freeName.toLowerCase()));

  usedNames.add(freeName.toLowerCase());
  return freeName;
}
