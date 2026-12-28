import { parseAddress } from '../../formulas/addresses';
import { moveFormula } from '../../formulas/moveFormula';
import { type FilePart, type SheetLimits } from '../../types/OpenedFile';
import { type TableStyle } from '../../types/TableStyle';
import {
  type Cell,
  type CellComment,
  type CellLink,
  type CellValue,
  type Column,
  type Position,
  type Row,
  type Sheet,
  type SheetFilter,
  type Table,
} from '../../types/Workbook';
import { parseIsoDate } from './dates';
import { readFormula } from './fileFormulas';
import { getLimits } from './getLimits';
import { parseRanges } from './ranges';
import { readConditionalFormats } from './readConditionalFormats';
import { readFilterColumns } from './readFilterColumns';
import { readHeaderPictures } from './readHeaderPictures';
import { readObjects } from './readObjects';
import { readPrintSettings } from './readPrintSettings';
import { type StyleSheet } from './readStyles';
import { readValidations } from './readValidations';
import { type Parts, readRelations, type Relation } from './relations';
import {
  getContent,
  type RawCell,
  type RawElement,
  type RawRow,
  readRichText,
  scanChildren,
  scanRows,
} from './sheetData';
import { getDigitWidth, toColumnPixels, toPixels } from './units';
import { readZoom } from './viewZoom';
import { getLinkAddresses } from './writeLinks';
import {
  decodeText,
  findAll,
  findChild,
  getPrefixedAttribute,
  getText,
  isTrue,
  parseXml,
  type XmlNode,
} from './xml';
import { createTooLargeError, readPart } from './zip';

export type SheetContext = {
  /** Shared by all the sheets, to refuse a file that has too many cells. */
  count: { cells: number };
  parts: Parts;
  sharedStrings: readonly string[];
  styles: StyleSheet;
  usesDates1904: boolean;
};

type SharedFormula = Position & { formula: string };

const DEFAULT_WIDTH_CHARACTERS = 8;
const DEFAULT_ROW_POINTS = 15;
const MAX_CELL_COUNT = 1_000_000;
/** The default widths are multiples of it. */
const WIDTH_STEP = 8;

export function getTableName({ attributes }: XmlNode): string {
  return attributes.get('displayName') ?? attributes.get('name') ?? '';
}

export async function readSheet(
  { id, isHidden, name }: Pick<Sheet, 'id' | 'isHidden' | 'name'>,
  context: SheetContext,
): Promise<{ limits: SheetLimits; sheet: Sheet; tables: Table[] }> {
  const { count, parts, styles } = context;
  const root = parseXml(await readPart(parts.get(id) as FilePart), 'sheetData');
  const relations = await readRelations(parts, id);
  const sheetData = findChild(root, 'sheetData');
  const rawRows = sheetData
    ? scanRows(sheetData, (cellCount) => {
        count.cells += cellCount;

        if (count.cells > MAX_CELL_COUNT) {
          throw createTooLargeError();
        }
      })
    : [];
  const { hasDataTable, rows } = readRows(rawRows, root.source, context);
  const view = findAll(root, 'sheetView').at(0);
  const format = findChild(root, 'sheetFormatPr')?.attributes;
  const digitWidth = getDigitWidth(styles.cells[0]);
  const columns = readColumns(root, digitWidth);
  const defaultColumnWidth = getDefaultColumnWidth(format, digitWidth);
  const defaultRowHeight = toPixels(
    Number(format?.get('defaultRowHeight') ?? DEFAULT_ROW_POINTS),
  );
  const drawing = findRelation(root, 'drawing', relations);
  const tables = await readTables(id, relations, context);
  const filter = readFilter(root);
  const headerDrawing = findRelation(root, 'legacyDrawingHF', relations);
  const sheet: Sheet = {
    columns,
    comments: await readComments(relations, parts),
    conditionalFormats: readConditionalFormats(root, styles),
    defaultColumnWidth,
    defaultRowHeight,
    ...(filter && { filter }),
    frozen: readFrozen(view),
    hasGridLines: isTrue(view?.attributes.get('showGridLines') ?? '1'),
    id,
    isHidden,
    links: readLinks(root, relations),
    merges: findAll(root, 'mergeCell').flatMap(({ attributes }) =>
      parseRanges(attributes.get('ref')),
    ),
    name,
    objects:
      drawing && parts.has(drawing.target)
        ? await readObjects(parts, drawing.target)
        : [],
    print: {
      ...readPrintSettings(root),
      ...(headerDrawing &&
        parts.has(headerDrawing.target) && {
          headerPictures: await readHeaderPictures(parts, headerDrawing.target),
        }),
    },
    rows,
    validations: readValidations(root),
    zoom: readZoom(view),
  };

  return {
    limits: await getLimits({ hasDataTable, parts, relations, root }),
    sheet,
    tables,
  };
}

function findRelation(
  root: XmlNode,
  name: string,
  relations: readonly Relation[],
): Relation | undefined {
  const node = findChild(root, name);
  const id = node && getPrefixedAttribute(node, 'id');

  return relations.find((relation) => id !== undefined && relation.id === id);
}

function getDefaultColumnWidth(
  format: ReadonlyMap<string, string> | undefined,
  digitWidth: number,
): number {
  const width = format?.get('defaultColWidth');

  if (width !== undefined) {
    return toColumnPixels(Number(width), digitWidth);
  }
  const characters = Number(
    format?.get('baseColWidth') ?? DEFAULT_WIDTH_CHARACTERS,
  );

  // With the margins of the cell.
  return Math.ceil((characters * digitWidth + 5) / WIDTH_STEP) * WIDTH_STEP;
}

function getRowHeight(
  attributes: ReadonlyMap<string, string>,
): number | undefined {
  const height = attributes.get('ht');

  return height === undefined ? undefined : toPixels(Number(height));
}

function hasNoHeaders({ attributes }: XmlNode): boolean {
  return attributes.get('headerRowCount') === '0';
}

function readColumns(root: XmlNode, digitWidth: number): Map<number, Column> {
  const columns = new Map<number, Column>();

  findChild(root, 'cols')?.children.forEach(({ attributes }) => {
    const styleIndex = Number(attributes.get('style') ?? 0);
    const width = attributes.get('width');
    const column: Column = {
      ...(isTrue(attributes.get('hidden')) && { isHidden: true }),
      ...(styleIndex > 0 && { styleIndex }),
      ...(width !== undefined && {
        width: toColumnPixels(Number(width), digitWidth),
      }),
    };
    const [range] = parseRanges(
      `A${attributes.get('min')}:A${attributes.get('max')}`,
    );

    for (let index = range.top; index <= range.bottom; index++) {
      columns.set(index, column);
    }
  });
  return columns;
}

/** The threads hold the text of the recent comments, the others are only for the old versions. */
async function readComments(
  relations: readonly Relation[],
  parts: Parts,
): Promise<Map<string, CellComment>> {
  const comments = new Map<string, CellComment>();
  const threads = new Map<string, string[]>();

  for (const { target, type } of relations) {
    const part = parts.get(target);

    if (part && type === 'comments') {
      const root = parseXml(await readPart(part));

      findAll(root, 'comment').forEach((comment) => {
        const text = findChild(comment, 'text');

        comments.set(comment.attributes.get('ref') ?? '', {
          text: text ? readRichText(root.source, text) : '',
        });
      });
    }
    if (part && type === 'threadedComment') {
      findAll(parseXml(await readPart(part)), 'threadedComment').forEach(
        (comment) => {
          const address = comment.attributes.get('ref') ?? '';

          threads.set(address, [
            ...(threads.get(address) ?? []),
            getText(findChild(comment, 'text')),
          ]);
        },
      );
    }
  }
  threads.forEach((texts, address) => {
    comments.set(address, { text: texts.join('\n') });
  });
  return comments;
}

function readFilter(node: XmlNode): SheetFilter | undefined {
  const filter = findChild(node, 'autoFilter');
  const range = parseRanges(filter?.attributes.get('ref')).at(0);

  return filter && range && { columns: readFilterColumns(filter), range };
}

function readFrozen(view: undefined | XmlNode): Sheet['frozen'] {
  const pane = findChild(view, 'pane')?.attributes;

  if (!pane?.get('state')?.startsWith('frozen')) {
    return { columns: 0, rows: 0 };
  }
  // What is before the first cell of the view stays visible too.
  const start = parseAddress(view?.attributes.get('topLeftCell') ?? '');
  const [columns, rows] = ['xSplit', 'ySplit'].map((name) =>
    Math.round(Number(pane.get(name) ?? 0)),
  );

  return {
    columns: columns && columns + (start?.column ?? 0),
    rows: rows && rows + (start?.row ?? 0),
  };
}

function readLinks(
  root: XmlNode,
  relations: readonly Relation[],
): Map<string, CellLink> {
  const links = new Map<string, CellLink>();

  findAll(root, 'hyperlink').forEach((link) => {
    const id = getPrefixedAttribute(link, 'id');
    const { target = '' } =
      relations.find((relation) => relation.id === id) ?? {};
    const location = link.attributes.get('location');
    const page = /^(?:https?:\/\/|mailto:)/i.test(target)
      ? target + (location ? `#${location}` : '')
      : '';

    const { addresses, isLarge } = getLinkAddresses(link);
    const item: CellLink = { page, ...(isLarge && { isLarge }) };

    addresses.forEach((address) => links.set(address, item));
  });
  return links;
}

function readRows(
  rawRows: readonly RawRow[],
  source: string,
  { sharedStrings, styles, usesDates1904 }: SheetContext,
): { hasDataTable: boolean; rows: Map<number, Row> } {
  const rows = new Map<number, Row>();
  const sharedFormulas = new Map<string, SharedFormula>();
  const emptyCells: Cell[] = [];
  let hasDataTable = false;

  const readFormulaOf = (
    formula: RawElement,
    { column, row }: Position,
    hasMetadata: boolean,
  ): Pick<Cell, 'arrayRange' | 'formula' | 'isDynamic'> => {
    const text = readFormula(getContent(source, formula));
    const { attributes } = formula;
    const type = attributes.get('t');
    const group = attributes.get('si') ?? '';

    if (type === 'shared' && text === '') {
      const shared = sharedFormulas.get(group);

      return shared
        ? {
            formula: moveFormula(shared.formula, {
              columns: column - shared.column,
              rows: row - shared.row,
            }),
          }
        : {};
    }
    if (type === 'shared') {
      sharedFormulas.set(group, { column, formula: text, row });
    }
    if (type === 'dataTable') {
      hasDataTable = true;
      const [first = '', second = ''] = [
        attributes.get('r1'),
        attributes.get('r2'),
      ];
      const inputs = isTrue(attributes.get('dt2D'))
        ? `${first},${second}`
        : isTrue(attributes.get('dtr'))
          ? `${first},`
          : `,${first}`;

      return {
        arrayRange: parseRanges(attributes.get('ref')).at(0),
        formula: `TABLE(${inputs})`,
      };
    }
    return {
      ...(type === 'array' && {
        arrayRange: parseRanges(attributes.get('ref')).at(0),
        // The metadata of a cell are only there for that
        ...(hasMetadata && { isDynamic: true }),
      }),
      ...(text !== '' && { formula: text }),
    };
  };

  const readValue = (
    type: string | undefined,
    element: RawElement | undefined,
  ): CellValue | undefined => {
    if (!element) {
      return undefined;
    }
    if (element.name === 'is') {
      return readRichText(source, element);
    }
    const text = getContent(source, element);

    switch (type) {
      case 'b':
        return isTrue(text.trim());
      case 'd':
        return parseIsoDate(text, usesDates1904);
      case 'e':
        return { error: text.trim() };
      case 's':
        return sharedStrings[Number(text)] ?? '';
      case 'str':
        return decodeText(text);
      default: {
        const value = Number(text);

        return text.trim() === '' || Number.isNaN(value) ? undefined : value;
      }
    }
  };

  const readCell = (raw: RawCell, row: number): Cell => {
    const index = Number(raw.attributes.get('s') ?? 0);
    const styleIndex = index < styles.cells.length ? index : 0;

    if (raw.contentStart === raw.contentEnd) {
      return (emptyCells[styleIndex] ??= { styleIndex });
    }
    const children = scanChildren(source, raw);
    const formula = children.find(({ name }) => name === 'f');
    const value = readValue(
      raw.attributes.get('t'),
      children.find(({ name }) => name === 'v' || name === 'is'),
    );

    return {
      ...(formula &&
        readFormulaOf(
          formula,
          { column: raw.index, row },
          raw.attributes.has('cm'),
        )),
      styleIndex,
      ...(value !== undefined && { value }),
    };
  };

  rawRows.forEach(({ attributes, cells, index }) => {
    const height = getRowHeight(attributes);
    const isHidden = isTrue(attributes.get('hidden'));
    const styleIndex = isTrue(attributes.get('customFormat'))
      ? Number(attributes.get('s') ?? 0)
      : 0;

    rows.set(index, {
      cells: new Map(cells.map((cell) => [cell.index, readCell(cell, index)])),
      ...(height !== undefined && { height }),
      ...(isHidden && { isHidden }),
      ...(styleIndex > 0 && { styleIndex }),
    });
  });
  return { hasDataTable, rows };
}

async function readTables(
  sheetId: string,
  relations: readonly Relation[],
  { parts, styles }: SheetContext,
): Promise<Table[]> {
  const tables = await Promise.all(
    relations
      .filter(({ target, type }) => type === 'table' && parts.has(target))
      .map(async ({ target }) => {
        const root = parseXml(await readPart(parts.get(target) as FilePart));
        const range = parseRanges(root.attributes.get('ref')).at(0);
        const filter = readFilter(root)?.columns;

        return range
          ? [
              {
                columns: findAll(root, 'tableColumn').map(({ attributes }) =>
                  decodeText(attributes.get('name') ?? ''),
                ),
                ...(filter && { filter }),
                ...(hasNoHeaders(root) && { hasNoHeaders: true }),
                hasTotals:
                  Number(root.attributes.get('totalsRowCount') ?? 0) > 0,
                name: getTableName(root),
                range,
                sheetId,
                style: readTableStyle(root, styles),
              },
            ]
          : [];
      }),
  );

  return tables.flat();
}

/** Without the parts that the table does not show. */
function readTableStyle(
  table: XmlNode,
  { readTableStyle: readStyle }: StyleSheet,
): TableStyle | undefined {
  const info = findChild(table, 'tableStyleInfo')?.attributes;
  const style = readStyle(info?.get('name') ?? '');
  const isShown = (name: string): boolean => isTrue(info?.get(name));

  return (
    style && {
      ...style,
      ...(!isShown('showFirstColumn') && { firstColumn: undefined }),
      ...(!isShown('showLastColumn') && { lastColumn: undefined }),
      ...(!isShown('showRowStripes') && {
        firstRowStripe: undefined,
        secondRowStripe: undefined,
      }),
      headerRow: hasNoHeaders(table) ? undefined : (style.headerRow ?? {}),
    }
  );
}
