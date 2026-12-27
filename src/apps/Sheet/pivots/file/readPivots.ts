import { parseRanges } from '../../file/helpers/ranges';
import { type SheetContext } from '../../file/helpers/readSheet';
import { readRelations } from '../../file/helpers/relations';
import {
  decodeText,
  findChild,
  parseXml,
  type XmlNode,
} from '../../file/helpers/xml';
import { readPart } from '../../file/helpers/zip';
import { getCell } from '../../store/utils/cells';
import {
  type PivotCaptions,
  type PivotDefinition,
  type PivotField,
  type PivotLine,
  type PivotTable,
} from '../../types/PivotTable';
import { type Sheet, type Workbook } from '../../types/Workbook';
import { CAPTION_ATTRIBUTES } from '../captions';
import { createLines, getShape } from '../createLines';
import { findPivotLimit } from './helpers/findPivotLimit';
import { readDefinition } from './helpers/readDefinition';
import { getFieldIndexes, readFields } from './helpers/readFields';
import { readLines } from './helpers/readLines';

const NO_LINES: PivotTable['lines'] = { columns: [], rows: [] };
const UNKNOWN_LAYOUT = 'a layout that this app cannot make';

/** Pivot tables of a file, whose cells are already read. */
export async function readPivots(
  workbook: Workbook,
  { parts, styles }: SheetContext,
): Promise<PivotTable[]> {
  const pivots: PivotTable[] = [];
  const hasSlicers = parts
    .keys()
    .some((path) => /(?:slicer|timeline)Cache/i.test(path));

  async function readRelated(path: string, type: string): Promise<XmlNode[]> {
    const relations = await readRelations(parts, path);

    return Promise.all(
      relations.flatMap(({ target, type: relationType }) => {
        const part = parts.get(target);

        return relationType === type && part
          ? [readPart(part).then((source) => parseXml(source))]
          : [];
      }),
    );
  }

  for (const sheet of workbook.sheets) {
    const relations = await readRelations(parts, sheet.id);

    for (const { target, type } of relations) {
      const part = parts.get(target);

      if (type !== 'pivotTable' || !part) {
        continue;
      }
      const table = parseXml(await readPart(part));
      const [cache] = await readRelated(target, 'pivotCacheDefinition');
      const pivot = readPlace(table, sheet);
      const name = findChild(table, 'pivotTableStyleInfo')?.attributes.get(
        'name',
      );

      pivots.push({
        ...pivot,
        ...(hasSlicers
          ? { limit: 'slicers' }
          : readContent(table, cache, pivot, sheet)),
        style: styles.readTableStyle(name ?? ''),
      });
    }
  }
  return pivots;

  function readContent(
    table: XmlNode,
    cache: undefined | XmlNode,
    { range }: PivotTable,
    sheet: Sheet,
  ): Pick<PivotTable, 'definition' | 'limit' | 'lines'> {
    try {
      const fields = cache
        ? readFields(table, cache, workbook.usesDates1904)
        : [];
      const limit = cache && findPivotLimit(table, cache, fields);
      const definition =
        cache && !limit
          ? readDefinition(table, cache, fields, workbook, styles.formats)
          : undefined;

      if (!definition) {
        return { limit: limit ?? 'a source out of this file', lines: NO_LINES };
      }
      if (!hasSameShape(table, definition)) {
        return { limit: UNKNOWN_LAYOUT, lines: NO_LINES };
      }
      const ownCaptions = readOwnCaptions(table);
      const lines = createLines(
        definition,
        readLines(table, 'row', fields, definition),
        readLines(table, 'col', fields, definition),
      );

      return {
        definition: {
          ...definition,
          captions: {
            ...readCaptions(table, definition, sheet, range),
            ...ownCaptions,
          },
          ownCaptions,
        },
        lines: {
          columns: fillLines(lines.columns, range.right - range.left + 1),
          rows: fillLines(lines.rows, range.bottom - range.top + 1),
        },
      };
    } catch {
      return { limit: 'something this app does not know', lines: NO_LINES };
    }
  }
}

/** The lines that the file does not describe have nothing special. */
function fillLines(lines: readonly PivotLine[], count: number): PivotLine[] {
  return Array.from(
    { length: count },
    (_, index) =>
      lines.at(index) ?? { family: '', kind: 'item' as const, path: [] },
  );
}

/** Whether its numbers are where the app would put them. */
function hasSameShape(table: XmlNode, definition: PivotDefinition): boolean {
  const { columns, rows, values } = definition;
  const { headerCount, labelCount } = getShape(definition);
  const location = findChild(table, 'location')?.attributes;

  return (
    columns.length + rows.length + values.length === 0 ||
    (Number(location?.get('firstDataRow')) === headerCount &&
      Number(location?.get('firstDataCol')) === labelCount)
  );
}

/** The texts that the file does not have elsewhere come from the cells. */
function readCaptions(
  table: XmlNode,
  definition: PivotDefinition,
  sheet: Sheet,
  { bottom, left, right, top }: PivotTable['range'],
): PivotCaptions {
  const { captions, columns, filters, hasGrandRow, layout, rows, values } =
    definition;
  const { headerCount, labelCount } = getShape(definition);
  const firstFilterRow = top - filters.length - 1;
  const readText = (
    condition: boolean,
    row: number,
    column: number,
  ): string | undefined => {
    const value = condition && getCell(sheet, { column, row })?.value;

    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const readFilter = (
    isFound: (field: PivotField) => boolean,
  ): string | undefined => {
    const index = filters.findIndex(isFound);

    return readText(index >= 0, firstFilterRow + index, left + 1);
  };

  return {
    ...captions,
    all: readFilter(({ shown }) => !shown) ?? captions.all,
    columns:
      readText(
        layout === 'compact' && columns.length > 0,
        top,
        left + labelCount,
      ) ?? captions.columns,
    grandTotal:
      (rows.length > 0 && hasGrandRow
        ? readText(true, bottom, left)
        : readText(
            columns.length > 0 &&
              definition.hasGrandColumn &&
              values.length < 2,
            top + 1,
            right,
          )) ?? captions.grandTotal,
    rows:
      readText(
        layout === 'compact' && rows.length > 0,
        top + headerCount - 1,
        left,
      ) ?? captions.rows,
    several:
      readFilter(({ shown = [] }) => shown.length > 1) ?? captions.several,
    values:
      decodeText(table.attributes.get('dataCaption') ?? '') || captions.values,
  };
}

function readOwnCaptions({
  attributes,
}: XmlNode): NonNullable<PivotDefinition['ownCaptions']> {
  return Object.fromEntries(
    Object.entries(CAPTION_ATTRIBUTES).flatMap(([name, attribute]) => {
      const caption = decodeText(attributes.get(attribute) ?? '');

      return caption === '' ? [] : [[name, caption]];
    }),
  );
}

function readPlace(table: XmlNode, { id: sheetId }: Sheet): PivotTable {
  const [range = { bottom: 0, left: 0, right: 0, top: 0 }] = parseRanges(
    findChild(table, 'location')?.attributes.get('ref'),
  );

  return {
    filterCount: getFieldIndexes(table, 'pageFields').length,
    lines: NO_LINES,
    name: decodeText(table.attributes.get('name') ?? ''),
    range,
    sheetId,
  };
}
