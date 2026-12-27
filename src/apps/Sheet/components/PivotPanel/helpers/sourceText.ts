import { tokenizeFormula } from '../../../formulas/tokenizeFormula';
import { findSource } from '../../../pivots/openSource';
import { getSheet } from '../../../store/utils/cells';
import { getReferenceText } from '../../../store/utils/formulaText';
import { type PivotSource } from '../../../types/PivotTable';
import { type Workbook } from '../../../types/Workbook';

/** Such as Sales!A1:D20, or the name of a table. */
export function getSourceText(source: PivotSource, workbook: Workbook): string {
  return 'name' in source
    ? source.name
    : getReferenceText(source.range, getSheet(workbook, source.sheetId).name);
}

/**
 * The cells without a sheet are in the one of the previous source.
 * @throws when there is nothing there.
 */
export function readSourceText(
  text: string,
  previousSource: PivotSource,
  workbook: Workbook,
): PivotSource {
  const [token, ...others] = tokenizeFormula(text.trim());
  const { range, sheetName } = others.length === 0 ? token : {};
  const sheetId =
    sheetName === undefined
      ? findSource(workbook, previousSource)?.sheet.id
      : workbook.sheets.find(
          ({ name }) => name.toLowerCase() === sheetName.toLowerCase(),
        )?.id;
  const source =
    range && sheetId !== undefined ? { range, sheetId } : { name: text.trim() };

  if (!findSource(workbook, source)) {
    throw new Error(
      `“${text.trim()}” is not a table nor a range of this file, such as A1:D20.`,
    );
  }
  return source;
}
