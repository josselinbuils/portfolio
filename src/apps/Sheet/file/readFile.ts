import { DEFAULT_PIVOT_STYLE } from '../pivots/createPivotStyle';
import { readPivots } from '../pivots/file/readPivots';
import {
  type FilePart,
  type OpenedFile,
  type SheetLimits,
} from '../types/OpenedFile';
import {
  type DefinedName,
  type Sheet,
  type Table,
  type Workbook,
} from '../types/Workbook';
import { readFormula } from './helpers/fileFormulas';
import { readSheet, type SheetContext } from './helpers/readSheet';
import { readStyles } from './helpers/readStyles';
import { readTheme } from './helpers/readTheme';
import {
  CONTENT_TYPES_PATH,
  type Parts,
  readContentTypes,
  readRelations,
} from './helpers/relations';
import { readRichText, scanChildren } from './helpers/sheetData';
import {
  findAll,
  findChild,
  getPrefixedAttribute,
  getText,
  isTrue,
  parseXml,
} from './helpers/xml';
import {
  createDamagedError,
  createPart,
  readPart,
  readZip,
} from './helpers/zip';

const UNKNOWN_FILE = 'This file is not a spreadsheet that can be opened here.';

/** Of the old .xls files, and of the recent ones once protected by a password. */
const OLD_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0];
const ZIP_SIGNATURE = [0x50, 0x4b];

export async function readFile(
  data: Uint8Array<ArrayBuffer>,
): Promise<OpenedFile> {
  if (startsWith(data, OLD_SIGNATURE)) {
    throw new Error(
      // The names of the content are in UTF-16.
      new TextDecoder('latin1').decode(data).includes('E\0n\0c\0r\0y\0p\0t\0')
        ? 'This file is protected by a password.'
        : 'This is an old .xls file. Save it as .xlsx in your spreadsheet app to open it here.',
    );
  }
  if (!startsWith(data, ZIP_SIGNATURE)) {
    throw new Error(UNKNOWN_FILE);
  }
  try {
    return await readWorkbook(readZip(data));
  } catch (error) {
    // What an unexpected content makes throw is not made for the visitor.
    throw error instanceof TypeError || error instanceof RangeError
      ? createDamagedError(error)
      : error;
  }
}

/** Path and content type of the workbook. */
async function getMainPart(
  parts: Parts,
): Promise<{ path: string; type: string }> {
  const contentTypes = parts.get(CONTENT_TYPES_PATH);
  const path = (await readRelations(parts, '')).find(
    ({ type }) => type === 'officeDocument',
  )?.target;

  if (parts.has('mimetype') || parts.has('content.xml')) {
    throw new Error(
      'This is an OpenDocument file. Save it as .xlsx in your spreadsheet app to open it here.',
    );
  }
  if (!contentTypes || path === undefined) {
    throw new Error(UNKNOWN_FILE);
  }
  const type = readContentTypes(parseXml(await readPart(contentTypes)))(path);

  if (type.includes('sheet.binary')) {
    throw new Error(
      'This is a .xlsb file. Save it as .xlsx in your spreadsheet app to open it here.',
    );
  }
  if (!parts.has(path) || !/sheet|excel/i.test(type)) {
    throw new Error(UNKNOWN_FILE);
  }
  return { path, type };
}

async function readSharedStrings(part: FilePart): Promise<string[]> {
  const source = await readPart(part);
  const root = parseXml(source, 'sst');

  return scanChildren(source, root).map((item) => readRichText(source, item));
}

/** A template makes an ordinary file, as in the other spreadsheet apps. */
async function readTemplate(parts: Parts): Promise<Parts> {
  const contentTypes = parts.get(CONTENT_TYPES_PATH);
  const source = contentTypes ? await readPart(contentTypes) : '';
  const newSource = source.replaceAll(
    /(ms-excel|spreadsheetml)\.template\./g,
    '$1.sheet.',
  );

  return newSource === source
    ? parts
    : new Map(parts).set(CONTENT_TYPES_PATH, await createPart(newSource));
}

async function readWorkbook(fileParts: Parts): Promise<OpenedFile> {
  const parts = await readTemplate(fileParts);
  const { path, type: mainType } = await getMainPart(parts);
  const root = parseXml(await readPart(parts.get(path) as FilePart));
  const relations = await readRelations(parts, path);
  const readRelated = async (type: string): Promise<string | undefined> => {
    const part = parts.get(
      relations.find((relation) => relation.type === type)?.target ?? '',
    );

    return part && (await readPart(part));
  };
  const usesDates1904 = isTrue(
    findChild(root, 'workbookPr')?.attributes.get('date1904'),
  );
  const strings = parts.get(
    relations.find(({ type }) => type === 'sharedStrings')?.target ?? '',
  );
  const theme = await readRelated('theme');
  const styles = readStyles(await readRelated('styles'), theme);
  const context: SheetContext = {
    count: { cells: 0 },
    parts,
    sharedStrings: strings ? await readSharedStrings(strings) : [],
    styles,
    usesDates1904,
  };
  const limits = new Map<string, SheetLimits>();
  const sheets: Sheet[] = [];
  const tables: Table[] = [];
  /** By position in the file, with nothing for the sheets that only hold a chart. */
  const sheetIds: (string | undefined)[] = [];

  for (const node of findChild(root, 'sheets')?.children ?? []) {
    const id = getPrefixedAttribute(node, 'id');
    const relation = relations.find((item) => item.id === id);

    if (relation?.type !== 'worksheet' || !parts.has(relation.target)) {
      sheetIds.push(undefined);
      continue;
    }
    const result = await readSheet(
      {
        id: relation.target,
        isHidden: (node.attributes.get('state') ?? 'visible') !== 'visible',
        name: node.attributes.get('name') ?? '',
      },
      context,
    );
    limits.set(relation.target, result.limits);
    sheetIds.push(relation.target);
    sheets.push(result.sheet);
    tables.push(...result.tables);
  }

  if (sheets.length === 0) {
    throw new Error('This file has no sheet with cells.');
  }
  const names = findAll(root, 'definedName').flatMap((node): DefinedName[] => {
    const position = node.attributes.get('localSheetId');
    const sheetId = sheetIds[Number(position)];

    return position !== undefined && sheetId === undefined
      ? []
      : [
          {
            formula: readFormula(getText(node)),
            name: node.attributes.get('name') ?? '',
            ...(sheetId !== undefined && { sheetId }),
          },
        ];
  });

  const calculation = findChild(root, 'calcPr')?.attributes;
  const workbook: Workbook = {
    hasOldValues: isTrue(calculation?.get('fullCalcOnLoad')),
    isIterative: isTrue(calculation?.get('iterate')),
    names,
    sheets,
    styles: styles.cells,
    tables,
    ...(theme && { theme: readTheme(theme) }),
    usesDates1904,
  };

  return {
    hasMacros: mainType.includes('macroEnabled'),
    limits,
    newPivotStyle: styles.readTableStyle(DEFAULT_PIVOT_STYLE),
    parts,
    workbook: { ...workbook, pivots: await readPivots(workbook, context) },
  };
}

function startsWith(data: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((byte, index) => data[index] === byte);
}
