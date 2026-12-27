import { writePivots } from '../pivots/file/writePivots';
import { isInRange } from '../store/utils/ranges';
import { type OpenedFile } from '../types/OpenedFile';
import {
  type Cell,
  type CellValue,
  type GetValue,
  type Position,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { checkWorkbook } from './helpers/checkWorkbook';
import { createContent, EMPTY_STYLES } from './helpers/emptyParts';
import { type GetFilledRange } from './helpers/fillArrays';
import { getDynamicArrayIndex } from './helpers/metadata';
import { moveObjects } from './helpers/moveObjects';
import { moveXml } from './helpers/moveXml';
import { PartsEditor } from './helpers/PartsEditor';
import {
  getOldCell,
  placeSheets,
  type SheetWriting,
} from './helpers/placeSheets';
import {
  CONTENT_TYPES_PATH,
  readContentTypes,
  type Relation,
} from './helpers/relations';
import { getDigitWidth } from './helpers/units';
import { hasUpdates, type SheetUpdates } from './helpers/updateFormula';
import { updateReferences } from './helpers/updateReferences';
import { writeComments } from './helpers/writeComments';
import { writeLinks } from './helpers/writeLinks';
import { writeObjects } from './helpers/writeObjects';
import { isSameValue } from './helpers/writeRows';
import { writeSheet } from './helpers/writeSheet';
import { createStyleWriter } from './helpers/writeStyles';
import { writeTables } from './helpers/writeTables';
import { writeWorkbook } from './helpers/writeWorkbook';
import {
  editXml,
  findAll,
  findChild,
  getPrefixedAttribute,
  isTrue,
  parseXml,
  updateTag,
} from './helpers/xml';
import { writeZip } from './helpers/zip';

const NEW_SHEET: Sheet = {
  columns: new Map(),
  comments: new Map(),
  conditionalFormats: [],
  defaultColumnWidth: 0,
  defaultRowHeight: 0,
  frozen: { columns: 0, rows: 0 },
  hasGridLines: true,
  id: '',
  isHidden: false,
  links: new Map(),
  merges: [],
  name: '',
  objects: [],
  rows: new Map(),
  validations: [],
};
/** Content types of the parts that refer to cells, apart from the sheets. */
const REFERRING_TYPES =
  /chart\+|chartex\+|controlproperties|drawing\+|pivotCacheDefinition|vmlDrawing/i;
const STYLES_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml';

/** Every part that did not change is written as it was. */
export async function writeFile(
  file: OpenedFile,
  workbook: Workbook,
  getValue: GetValue,
  /** Whether the value of a formula is an old one, as it cannot be calculated. */
  isOutdated: (sheetId: string, position: Position) => boolean = () => false,
  getFilledRange: GetFilledRange = () => undefined,
): Promise<Uint8Array<ArrayBuffer>> {
  if (workbook === file.workbook) {
    return writeZip(file.parts);
  }
  checkWorkbook(file, workbook);

  const editor = new PartsEditor(file.parts);
  const fileWorkbook = file.workbook;
  const workbookPath = await findTarget(editor, '', 'officeDocument');
  const { copyUpdates, updates, writings } = await placeSheets(
    file,
    workbook,
    editor,
    workbookPath,
    getValue,
    getFilledRange,
  );
  const stylesPath = await findTarget(editor, workbookPath, 'styles');
  const styles = createStyleWriter(
    editor.has(stylesPath)
      ? await editor.read(stylesPath)
      : createContent(EMPTY_STYLES, await editor.read(workbookPath)),
    workbook.styles,
    fileWorkbook.styles.length,
  );
  const dynamicArrayIndex = writings.some(({ hasDynamic }) => hasDynamic)
    ? await getDynamicArrayIndex(editor, workbookPath)
    : undefined;

  const charts = new Map<string, string>();

  for (const writing of writings) {
    const { isDynamic, isFilled, origin, path, sheet } = writing;
    const getCurrentValue = (
      cell: Cell,
      position: Position,
    ): CellValue | undefined =>
      cell.formula !== undefined || isFilled(position)
        ? getValue(sheet.id, position)
        : cell.value;
    const isUpdated = origin !== undefined && hasUpdates(writing.updates);

    if (
      sheet === origin &&
      !isUpdated &&
      workbook.tables === fileWorkbook.tables &&
      hasSameValues(sheet, getCurrentValue)
    ) {
      continue;
    }
    let source = await editor.read(path);

    if (isUpdated) {
      source = moveXml(source, origin.name, writing.updates);
    }
    if (origin) {
      source = await writeTables(source, {
        ...writing,
        editor,
        fileWorkbook,
        origin,
        workbook,
      });
      await moveObjects(editor, path, sheet.changes ?? []);
    }
    source = await writeObjects(source, {
      charts,
      editor,
      origin,
      path,
      sheet,
    });
    source = await writeLinks(source, { ...writing, editor, file });
    source = await writeComments(source, {
      ...writing,
      editor,
      file,
      workbook,
    });
    editor.write(
      path,
      writeSheet(source, getDigitWidth(fileWorkbook.styles[0]), {
        changes: sheet.changes ?? [],
        getCurrentValue,
        getDynamicIndex: (position) =>
          isDynamic(position) ? dynamicArrayIndex : undefined,
        getTableName: (position) =>
          workbook.tables.find(
            ({ range, sheetId }) =>
              sheetId === sheet.id && isInRange(range, position),
          )?.name,
        oldSheet: origin ?? NEW_SHEET,
        sheet,
        styles,
      }),
    );
  }
  await writeReferences(editor, updates, copyUpdates);
  await writePivots(editor, workbookPath, {
    getFormatId: styles.getFormatId,
    getValue,
    workbook,
    writings,
  });

  // Their formulas have already been updated
  for (const [path, source] of charts) {
    await editor.read(path);
    editor.write(path, source);
  }
  const stylesSource = styles.getSource();

  if (stylesSource !== undefined && editor.has(stylesPath)) {
    editor.write(stylesPath, stylesSource);
  } else if (stylesSource !== undefined) {
    const newPath = workbookPath.replace(/[^/]*$/, 'styles.xml');
    await editor.addPart(newPath, STYLES_TYPE, stylesSource);
    await editor.addRelation(workbookPath, 'styles', newPath);
  }

  const relations = await editor.getRelations(workbookPath);
  const sheetPaths = new Map(
    writings.map(({ path, sheet }) => [sheet.id, path]),
  );
  const workbookSource = await editor.read(workbookPath);
  const newWorkbookSource = writeWorkbook(workbookSource, {
    fileWorkbook,
    needsCalculation: writings.some(({ isFilled, sheet }) =>
      hasCell(
        sheet,
        (position, { formula }) =>
          (formula !== undefined || isFilled(position)) &&
          (getValue(sheet.id, position) === undefined ||
            isOutdated(sheet.id, position)),
      ),
    ),
    relations,
    sheetPaths,
    workbook,
  });
  editor.write(workbookPath, newWorkbookSource);
  const activePath = getActivePath(newWorkbookSource, relations);

  if (activePath !== getActivePath(workbookSource, relations)) {
    await selectTab(editor, relations, activePath);
  }
  const removedSheets = fileWorkbook.sheets.filter(
    ({ id }) => !sheetPaths.has(id),
  );
  const hasNewFormulas =
    removedSheets.length > 0 || !writings.every(hasSameFormulas);

  for (const { id, target, type } of relations) {
    // Excel finds the order of the calculations again.
    if (
      (type === 'calcChain' && hasNewFormulas) ||
      removedSheets.some((sheet) => sheet.id === target)
    ) {
      await editor.removeRelation(workbookPath, id);
    }
  }
  return writeZip(await editor.getParts());
}

async function findTarget(
  editor: PartsEditor,
  path: string,
  type: string,
): Promise<string> {
  return (
    (await editor.getRelations(path)).find((relation) => relation.type === type)
      ?.target ?? ''
  );
}

/** Part of the sheet that is shown first. */
function getActivePath(
  source: string,
  relations: readonly Relation[],
): string | undefined {
  const root = parseXml(source);
  const index = findAll(root, 'workbookView')
    .at(0)
    ?.attributes.get('activeTab');
  const node = findChild(root, 'sheets')?.children.at(Number(index ?? 0));
  const id = node && getPrefixedAttribute(node, 'id');

  return relations.find((relation) => relation.id === id)?.target;
}

function hasCell(
  { rows }: Sheet,
  condition: (position: Position, cell: Cell) => boolean,
): boolean {
  return rows
    .entries()
    .some(([row, { cells }]) =>
      cells
        .entries()
        .some(([column, cell]) => condition({ column, row }, cell)),
    );
}

/** Whether the same cells have a formula. */
function hasSameFormulas({ origin, sheet }: SheetWriting): boolean {
  const countFormulas = ({ rows }: Sheet): number => {
    let count = 0;

    rows.forEach(({ cells }) =>
      cells.forEach(({ formula }) => {
        count += formula === undefined ? 0 : 1;
      }),
    );
    return count;
  };

  return (
    sheet === origin ||
    (!sheet.changes?.length &&
      countFormulas(sheet) === countFormulas(origin ?? NEW_SHEET) &&
      !hasCell(sheet, (position, { arrayRange, formula }) => {
        const oldCell = getOldCell(sheet, origin, position);

        return (
          formula !== undefined &&
          (oldCell?.formula === undefined ||
            (oldCell.arrayRange === undefined) !== (arrayRange === undefined))
        );
      }))
  );
}

function hasSameValues(
  sheet: Sheet,
  getCurrentValue: (cell: Cell, position: Position) => CellValue | undefined,
): boolean {
  return !hasCell(
    sheet,
    (position, cell) =>
      !isSameValue(cell.value, getCurrentValue(cell, position)),
  );
}

/** Otherwise Excel selects several sheets, and changes all of them at once. */
async function selectTab(
  editor: PartsEditor,
  relations: readonly Relation[],
  activePath: string | undefined,
): Promise<void> {
  for (const { target, type } of relations) {
    if (type.endsWith('sheet') && editor.has(target)) {
      const isActive = target === activePath;
      const source = await editor.read(target);
      const views = findAll(parseXml(source, 'sheetData'), 'sheetView');

      editor.write(
        target,
        editXml(
          source,
          views
            .filter(
              ({ attributes }) =>
                isTrue(attributes.get('tabSelected')) !== isActive,
            )
            .map((view) =>
              updateTag(view, [['tabSelected', isActive ? 1 : undefined]]),
            ),
        ),
      );
    }
  }
}

/** In the charts, the drawings, the controls and the sources of the pivot tables. */
async function writeReferences(
  editor: PartsEditor,
  updates: SheetUpdates,
  copyUpdates: ReadonlyMap<string, SheetUpdates>,
): Promise<void> {
  if (!hasUpdates(updates) && copyUpdates.size === 0) {
    return;
  }
  const getContentType = readContentTypes(
    parseXml(await editor.read(CONTENT_TYPES_PATH)),
  );

  for (const path of editor.getPaths()) {
    if (!REFERRING_TYPES.test(getContentType(path))) {
      continue;
    }
    editor.write(
      path,
      updateReferences(
        await editor.read(path),
        copyUpdates.get(path) ?? updates,
      ),
    );
  }
}
