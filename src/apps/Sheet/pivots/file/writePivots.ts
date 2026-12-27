import { setChild, WORKBOOK_ELEMENTS } from '../../file/helpers/elements';
import { createContent } from '../../file/helpers/emptyParts';
import { type PartsEditor } from '../../file/helpers/PartsEditor';
import { type SheetWriting } from '../../file/helpers/placeSheets';
import { getRangeAddress } from '../../file/helpers/ranges';
import { type Relation, RELATION_TYPES } from '../../file/helpers/relations';
import {
  decodeText,
  editXml,
  findChild,
  getPrefixedAttribute,
  getXml,
  parseXml,
  serialize,
  updateTag,
  type XmlNode,
} from '../../file/helpers/xml';
import { getSheet } from '../../store/utils/cells';
import { type PivotTable } from '../../types/PivotTable';
import { type GetValue, type Workbook } from '../../types/Workbook';
import { isKnownPivot, type KnownPivot } from '../areas';
import { openPivotSource } from '../dateGroups';
import { type FileField, readFields } from './helpers/readFields';
import { writeCache } from './helpers/writeCache';
import { writeTable } from './helpers/writeTable';

type PivotsWriting = {
  getFormatId: (format: string) => number;
  getValue: GetValue;
  workbook: Workbook;
  writings: readonly SheetWriting[];
};

const CACHE_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheDefinition+xml';
const TABLE_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.pivotTable+xml';

/** The tables that did not change keep their parts, apart from the address of the ones that moved. */
export async function writePivots(
  editor: PartsEditor,
  workbookPath: string,
  { getFormatId, getValue, workbook, writings }: PivotsWriting,
): Promise<void> {
  /** Caches that lost a table. */
  const leftCaches = new Set<string>();

  for (const { path, sheet } of writings) {
    const newPivots = new Set(
      workbook.pivots?.filter(({ sheetId }) => sheetId === sheet.id),
    );

    for (const { id, target } of await findRelations(
      editor,
      path,
      'pivotTable',
    )) {
      const root = parseXml(await editor.read(target));
      const name = decodeText(root.attributes.get('name') ?? '');
      const pivot = [...newPivots].find((item) => item.name === name);

      if (!pivot) {
        await leaveCache(target);
        await editor.removeRelation(path, id);
        continue;
      }
      newPivots.delete(pivot);

      if (pivot.isChanged && isKnownPivot(pivot)) {
        await writePivot(pivot, target, root);
      } else {
        editor.write(target, writePlace(root, pivot));
      }
    }
    for (const pivot of [...newPivots].filter(isKnownPivot)) {
      const target = editor.getFreePath('xl/pivotTables/pivotTable1.xml');
      await editor.addPart(target, TABLE_TYPE, '');
      await editor.addRelation(path, 'pivotTable', target);
      await writePivot(pivot, target);
    }
  }
  await removeCaches();

  /** Gives the id of the cache. */
  async function addCache(path: string): Promise<number> {
    const root = parseXml(await editor.read(workbookPath));
    const list = findChild(root, 'pivotCaches');
    const caches = list?.children ?? [];
    const cacheId =
      Math.max(
        0,
        ...caches.map(({ attributes }) => Number(attributes.get('cacheId'))),
      ) + 1;
    const relationId = await editor.addRelation(
      workbookPath,
      'pivotCacheDefinition',
      path,
    );

    await writeCacheList([
      ...caches.map(getXml),
      serialize(
        `${root.prefix}pivotCache`,
        [
          ['cacheId', cacheId],
          ['r:id', relationId],
          ['xmlns:r', RELATION_TYPES],
        ],
        '',
      ),
    ]);
    return cacheId;
  }

  /** Unlinks a table from the values of its source. */
  async function leaveCache(path: string): Promise<void> {
    for (const { id, target } of await findRelations(
      editor,
      path,
      'pivotCacheDefinition',
    )) {
      leftCaches.add(target);
      await editor.removeRelation(path, id);
    }
  }

  /** The ones that no table uses any more. */
  async function removeCaches(): Promise<void> {
    if (leftCaches.size === 0) {
      return;
    }
    for (const { path } of writings) {
      for (const { target } of await findRelations(
        editor,
        path,
        'pivotTable',
      )) {
        const caches = await findRelations(
          editor,
          target,
          'pivotCacheDefinition',
        );
        caches.forEach((cache) => leftCaches.delete(cache.target));
      }
    }
    for (const { id, target } of await findRelations(
      editor,
      workbookPath,
      'pivotCacheDefinition',
    )) {
      if (leftCaches.has(target)) {
        const list = findChild(
          parseXml(await editor.read(workbookPath)),
          'pivotCaches',
        );
        await writeCacheList(
          (list?.children ?? [])
            .filter((node) => getPrefixedAttribute(node, 'id') !== id)
            .map(getXml),
        );
        await editor.removeRelation(workbookPath, id);
      }
    }
  }

  async function writeCacheList(caches: readonly string[]): Promise<void> {
    const source = await editor.read(workbookPath);
    const root = parseXml(source);

    editor.write(
      workbookPath,
      editXml(source, [
        setChild(
          root,
          WORKBOOK_ELEMENTS,
          'pivotCaches',
          caches.length > 0
            ? serialize(`${root.prefix}pivotCaches`, [], caches.join(''))
            : '',
        ),
      ]),
    );
  }

  async function writePivot(
    pivot: KnownPivot,
    path: string,
    oldRoot?: XmlNode,
  ): Promise<void> {
    const { definition } = pivot;
    const { columns, filters, rows, values } = definition;
    const source = openPivotSource(workbook, definition, getValue);
    const cachePath = editor.getFreePath(
      'xl/pivotCache/pivotCacheDefinition1.xml',
    );
    const workbookSource = await editor.read(workbookPath);
    const oldTable = oldRoot && (await readOldTable(path, oldRoot));

    // Its last update may have failed
    if (
      [...columns, ...filters, ...rows, ...values].some(
        ({ name }) => !source.names.includes(name),
      )
    ) {
      throw new Error(
        `The pivot table of “${getSheet(workbook, pivot.sheetId).name}” no longer follows its source: change its fields, or delete it.`,
      );
    }

    await leaveCache(path);
    await editor.addPart(
      cachePath,
      CACHE_TYPE,
      createContent(
        writeCache(definition, source, workbook, getFormatId),
        workbookSource,
      ),
    );
    await editor.addRelation(path, 'pivotCacheDefinition', cachePath);
    editor.write(
      path,
      createContent(
        writeTable(
          pivot,
          source,
          await addCache(cachePath),
          getFormatId,
          oldTable,
        ),
        workbookSource,
      ),
    );
  }

  /** What the table was in the file. */
  async function readOldTable(
    path: string,
    root: XmlNode,
  ): Promise<{ fields: FileField[]; root: XmlNode }> {
    const cache = (
      await findRelations(editor, path, 'pivotCacheDefinition')
    ).at(0);

    return {
      fields: cache
        ? readFields(
            root,
            parseXml(await editor.read(cache.target)),
            workbook.usesDates1904,
          )
        : [],
      root,
    };
  }
}

async function findRelations(
  editor: PartsEditor,
  path: string,
  type: string,
): Promise<Relation[]> {
  return (await editor.getRelations(path)).filter(
    (relation) => relation.type === type && editor.has(relation.target),
  );
}

function writePlace(root: XmlNode, { range }: PivotTable): string {
  const { source } = root;
  const location = findChild(root, 'location');
  const address = getRangeAddress(range);

  return !location || location.attributes.get('ref') === address
    ? source
    : editXml(source, [updateTag(location, [['ref', address]])]);
}
