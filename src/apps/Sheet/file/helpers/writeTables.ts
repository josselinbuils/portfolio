import { removeTableReferences } from '../../formulas/changeStructure';
import {
  type TableUpdate,
  updateTableReferences,
} from '../../formulas/updateTableReferences';
import { getTableFilter } from '../../store/utils/filters';
import {
  type Sheet,
  type StructureChange,
  type Table,
  type Workbook,
} from '../../types/Workbook';
import { getOldIndex, moveRange } from './changes';
import { setChild } from './elements';
import { moveXml } from './moveXml';
import { type PartsEditor } from './PartsEditor';
import { type SheetWriting } from './placeSheets';
import { getRangeAddress, isSameArrayRange } from './ranges';
import { getTableName } from './readSheet';
import { hasUpdates } from './updateFormula';
import { writeFilter } from './writeFilter';
import {
  decodeText,
  editXml,
  encodeCharacters,
  findChild,
  getPrefixedAttribute,
  getXml,
  parseXml,
  removeChildren,
  serialize,
  updateTag,
  updateText,
  type XmlNode,
} from './xml';

type TablesWriting = Pick<SheetWriting, 'path' | 'sheet' | 'updates'> & {
  editor: PartsEditor;
  fileWorkbook: Workbook;
  origin: Sheet;
  workbook: Workbook;
};

/** First ones of a table, in the order that the format wants. */
const TABLE_ELEMENTS = ['autoFilter', 'sortState', 'tableColumns'];
const COLUMN_FORMULA =
  /(<(?:\w+:)?(?:calculatedColumnFormula|totalsRowFormula)(?:\s[^>]*)?>)([^<]+)/g;

/** Writes the tables of a sheet, and gives its source without the ones that were removed. */
export async function writeTables(
  source: string,
  writing: TablesWriting,
): Promise<string> {
  const { editor, fileWorkbook, origin, path, sheet, updates } = writing;
  const tableUpdates = getTableUpdates(writing);
  const newTables = new Map(
    fileWorkbook.tables.map((oldTable) => {
      const { table } = findCurrentTable(oldTable, writing);

      return [table ?? oldTable, table];
    }),
  );
  const removedIds = new Set<string>();

  for (const { id, target, type } of await editor.getRelations(path)) {
    if (type !== 'table' || !editor.has(target)) {
      continue;
    }
    const text = await editor.read(target);
    const name = getTableName(parseXml(text));
    const oldTable = fileWorkbook.tables.find((table) => table.name === name);

    if (!oldTable) {
      continue;
    }
    const table = findNewTable(oldTable, writing.workbook, sheet);

    if (!table) {
      removedIds.add(id);
      await editor.removeRelation(path, id);
      continue;
    }
    const movedText = hasUpdates(updates)
      ? moveXml(text, origin.name, updates)
      : text;
    const newText = (
      table === oldTable
        ? movedText
        : writeTable(movedText, table, oldTable, sheet.changes)
    ).replace(
      COLUMN_FORMULA,
      (_, start: string, content: string) =>
        start +
        updateText(content, (formula) =>
          removeTableReferences(
            updateTableReferences(formula, tableUpdates, name),
            newTables,
          ),
        ),
    );
    editor.write(
      target,
      table.name === name
        ? newText
        : await nameCopy(newText, table.name, editor),
    );
  }
  return removedIds.size > 0 ? removeTableParts(source, removedIds) : source;
}

/** What a table of the file is now, seen from a sheet that can be a copy. */
function findCurrentTable(
  oldTable: Table,
  { origin, sheet, workbook }: TablesWriting,
): { sheet?: Sheet; table?: Table } {
  const tableSheet =
    oldTable.sheetId === origin.id
      ? sheet
      : workbook.sheets.find(({ id }) => id === oldTable.sheetId);

  return {
    sheet: tableSheet,
    table: tableSheet && findNewTable(oldTable, workbook, tableSheet),
  };
}

/** Table of a sheet, or of its copy, that was in the file. */
function findNewTable(
  { name, range, sheetId }: Table,
  { tables }: Workbook,
  { changes = [], id }: Sheet,
): Table | undefined {
  return tables.find(
    (table) =>
      table.sheetId === id &&
      (id === sheetId
        ? table.name === name
        : isSameArrayRange(moveRange(range, changes), table.range)),
  );
}

/** Index in the table of the file, or -1 for a new column. */
function getOldColumn(
  index: number,
  { range }: Table,
  oldTable: Table,
  changes: readonly StructureChange[] = [],
): number {
  const column = getOldIndex(range.left + index, 'column', changes);

  return column === undefined ? -1 : column - oldTable.range.left;
}

/** What happened to the tables of the file. */
function getTableUpdates(writing: TablesWriting): Map<string, TableUpdate> {
  const updates = new Map<string, TableUpdate>();

  writing.fileWorkbook.tables.forEach((oldTable) => {
    const { sheet, table } = findCurrentTable(oldTable, writing);

    if (table) {
      updates.set(oldTable.name.toLowerCase(), {
        columns: new Map(
          table.columns.flatMap((column, index) => {
            const oldName = oldTable.columns[
              getOldColumn(index, table, oldTable, sheet?.changes)
            ] as string | undefined;

            return oldName === undefined || oldName === column
              ? []
              : [[oldName.toLowerCase(), column] as const];
          }),
        ),
        name: table.name,
      });
    }
  });
  return updates;
}

/** The tables of a file have their own name and number. */
async function nameCopy(
  source: string,
  name: string,
  editor: PartsEditor,
): Promise<string> {
  const ids = [0];

  for (const path of editor.getPaths()) {
    if (/\/tables\/[^/]*\.xml$/i.test(path)) {
      ids.push(Number(parseXml(await editor.read(path)).attributes.get('id')));
    }
  }
  return editXml(source, [
    updateTag(parseXml(source), [
      ['id', Math.max(...ids) + 1],
      ['name', name],
      ['displayName', name],
    ]),
  ]);
}

function removeTableParts(source: string, ids: ReadonlySet<string>): string {
  const root = parseXml(source, 'sheetData');
  const list = findChild(root, 'tableParts');
  const isRemoved = (node: XmlNode): boolean =>
    ids.has(getPrefixedAttribute(node, 'id') ?? '');

  if (!list || list.children.every(isRemoved)) {
    return removeChildren(root, (node) => node === list);
  }
  const children = list.children.filter((node) => !isRemoved(node));

  return editXml(source, [
    {
      end: list.end,
      start: list.start,
      text: serialize(
        list.prefix + list.name,
        [['count', children.length]],
        children.map(getXml).join(''),
      ),
    },
  ]);
}

/** The source of a table, already moved with its sheet, with its current cells and columns. */
function writeTable(
  source: string,
  table: Table,
  oldTable: Table,
  changes: readonly StructureChange[] | undefined,
): string {
  const { columns, hasTotals, range } = table;
  const root = parseXml(source);
  const { prefix } = root;
  const list = findChild(root, 'tableColumns');
  const ids = list?.children.map(({ attributes }) =>
    Number(attributes.get('id') ?? 0),
  );
  let nextId = Math.max(0, ...(ids ?? [])) + 1;

  const content = columns.map((name, index) => {
    const node = list?.children[getOldColumn(index, table, oldTable, changes)];

    if (node && decodeText(node.attributes.get('name') ?? '') === name) {
      return getXml(node);
    }
    return serialize(
      `${prefix}tableColumn`,
      new Map([
        ...(node?.attributes ?? [['id', String(nextId++)] as const]),
        ['name', encodeCharacters(name).replaceAll('\n', '_x000a_')] as const,
      ]),
      node ? source.slice(node.contentStart, node.contentEnd) : '',
    );
  });
  const edits = [
    updateTag(root, [
      ['ref', getRangeAddress(range)],
      [
        'totalsRowCount',
        hasTotals ? root.attributes.get('totalsRowCount') : undefined,
      ],
    ]),
  ];

  const filterText = writeFilter(root, getTableFilter(table));

  if (filterText !== '' || findChild(root, 'autoFilter')) {
    edits.push(setChild(root, TABLE_ELEMENTS, 'autoFilter', filterText));
  }
  if (list) {
    edits.push({
      end: list.end,
      start: list.start,
      text: serialize(
        prefix + list.name,
        [['count', columns.length]],
        content.join(''),
      ),
    });
  }
  return editXml(source, edits);
}
