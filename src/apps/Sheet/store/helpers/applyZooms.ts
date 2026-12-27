import { type Workbook } from '../../types/Workbook';

/** Puts in the sheets the zooms that were changed, in whole percents as in the files. */
export function applyZooms(
  workbook: Workbook,
  zooms: ReadonlyMap<string, number>,
): Workbook {
  const sheets = workbook.sheets.map((sheet) => {
    const { zoom: fileZoom = 1 } = sheet;
    const zoom = Math.round((zooms.get(sheet.id) ?? fileZoom) * 100) / 100;

    return zoom === fileZoom ? sheet : { ...sheet, zoom };
  });

  return sheets.some((sheet, index) => sheet !== workbook.sheets[index])
    ? { ...workbook, sheets }
    : workbook;
}
