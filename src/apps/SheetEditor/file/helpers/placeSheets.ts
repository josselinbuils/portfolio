import { type OpenedFile } from '../../types/OpenedFile';
import {
  type Cell,
  type GetValue,
  type Position,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { getOldIndex } from './changes';
import { findOrigin } from './checkWorkbook';
import { createContent, EMPTY_SHEET } from './emptyParts';
import {
  fillArrays,
  type FilledSheet,
  type GetFilledRange,
} from './fillArrays';
import { type PartsEditor } from './PartsEditor';
import { CONTENT_TYPES_PATH, readContentTypes } from './relations';
import { type SheetUpdates } from './updateFormula';
import { editXml, findAll, parseXml, updateTag } from './xml';

/** Where a sheet comes from and where it goes. */
export type SheetWriting = FilledSheet & {
  /** Sheet of the file, missing for a new one. */
  origin?: Sheet;
  path: string;
  updates: SheetUpdates;
};

/** Cell of the file at the place that a position had there. */
export function getOldCell(
  { changes = [] }: Sheet,
  origin: Sheet | undefined,
  { column, row }: Position,
): Cell | undefined {
  return origin?.rows
    .get(getOldIndex(row, 'row', changes) ?? -1)
    ?.cells.get(getOldIndex(column, 'column', changes) ?? -1);
}

/** Makes the parts of the sheets that were added, as they were in the file for the copies. */
export async function placeSheets(
  file: OpenedFile,
  workbook: Workbook,
  editor: PartsEditor,
  workbookPath: string,
  getValue: GetValue,
  getFilledRange: GetFilledRange,
): Promise<{
  /** What happened to the sheets, for the parts that belong to a copy. */
  copyUpdates: Map<string, SheetUpdates>;
  updates: SheetUpdates;
  writings: SheetWriting[];
}> {
  const copyUpdates = new Map<string, SheetUpdates>();
  const updates = getUpdates(file, workbook);
  const writings: SheetWriting[] = [];

  for (const sheet of workbook.sheets) {
    const origin = findOrigin(sheet, file);
    const filledSheet = fillArrays(
      sheet,
      getValue,
      getFilledRange,
      ({ formula, isDynamic }, position) => {
        const oldCell = getOldCell(sheet, origin, position);

        return oldCell?.formula === formula && oldCell?.isDynamic === isDynamic;
      },
    );
    let path = sheet.id;
    let sheetUpdates = updates;

    if (!origin) {
      path = await addSheet(editor, workbookPath, file);
    } else if (origin.id !== sheet.id) {
      const copies = await editor.copyPart(origin.id);
      path = copies.get(origin.id) ?? '';
      editor.write(path, prepareCopy(await editor.read(path)));
      await editor.addRelation(workbookPath, 'worksheet', path);
      sheetUpdates = new Map(updates).set(origin.name.toLowerCase(), {
        changes: sheet.changes ?? [],
        name: sheet.name,
      });
      copies.forEach((copyPath) => copyUpdates.set(copyPath, sheetUpdates));
    }
    writings.push({ ...filledSheet, origin, path, updates: sheetUpdates });
  }
  return { copyUpdates, updates, writings };
}

async function addSheet(
  editor: PartsEditor,
  workbookPath: string,
  file: OpenedFile,
): Promise<string> {
  const [{ id: firstPath }] = file.workbook.sheets;
  const path = editor.getFreePath(firstPath);
  const contentTypes = parseXml(await editor.read(CONTENT_TYPES_PATH));

  await editor.addPart(
    path,
    readContentTypes(contentTypes)(firstPath),
    createContent(EMPTY_SHEET, await editor.read(workbookPath)),
  );
  await editor.addRelation(workbookPath, 'worksheet', path);

  return path;
}

function getUpdates(
  { workbook: fileWorkbook }: OpenedFile,
  workbook: Workbook,
): SheetUpdates {
  return new Map(
    fileWorkbook.sheets.map(({ id, name }) => {
      const sheet = workbook.sheets.find((item) => item.id === id);

      return [
        name.toLowerCase(),
        { changes: sheet?.changes ?? [], name: sheet?.name },
      ];
    }),
  );
}

/** Without what only one sheet can have. */
function prepareCopy(source: string): string {
  const root = parseXml(source, 'sheetData');

  return editXml(source, [
    ...findAll(root, 'sheetPr').map((node) =>
      updateTag(node, [['codeName', undefined]]),
    ),
    ...findAll(root, 'sheetView').map((node) =>
      updateTag(node, [['tabSelected', undefined]]),
    ),
  ]);
}
