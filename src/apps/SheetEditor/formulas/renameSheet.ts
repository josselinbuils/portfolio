import { type SheetUpdate, updateFormula } from '../file/helpers/updateFormula';
import { type Workbook } from '../types/Workbook';
import { updateFormulas } from './helpers/updateFormulas';

/** Changes the name of a sheet, also in all the formulas. */
export function renameSheet(
  workbook: Workbook,
  sheetId: string,
  name: string,
): Workbook {
  const { names, sheets } = workbook;
  const previousName = sheets.find(({ id }) => id === sheetId)?.name;

  if (previousName === undefined || previousName === name) {
    return workbook;
  }
  // The names are in pairs in the references to several sheets, such as Sheet1:Sheet3!A1
  const updates = new Map<string, SheetUpdate>(
    [
      [previousName, name],
      ...sheets.flatMap((sheet) => [
        [`${previousName}:${sheet.name}`, `${name}:${sheet.name}`],
        [`${sheet.name}:${previousName}`, `${sheet.name}:${name}`],
      ]),
    ].map(([previous, next]) => [
      previous.toLowerCase(),
      { changes: [], name: next },
    ]),
  );

  return {
    ...workbook,
    names: names.map((definedName) => ({
      ...definedName,
      formula: updateFormula(definedName.formula, updates),
    })),
    sheets: sheets.map((sheet) => ({
      ...updateFormulas(sheet, (formula) => updateFormula(formula, updates)),
      name: sheet.id === sheetId ? name : sheet.name,
    })),
  };
}
