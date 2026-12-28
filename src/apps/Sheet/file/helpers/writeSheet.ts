import { getAddress } from '../../formulas/addresses';
import { type Range, type Sheet } from '../../types/Workbook';
import { getOldIndex } from './changes';
import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { writeHeaderFooter } from './headerFooter';
import { getRangeAddress, parseRanges } from './ranges';
import { toColumnWidth, toRowHeight } from './units';
import { getZoomAttributes } from './viewZoom';
import { writeFilter } from './writeFilter';
import { type RowsWriting, writeRows } from './writeRows';
import { writeRules } from './writeRules';
import {
  editXml,
  findAll,
  findChild,
  getXml,
  parseXml,
  serialize,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from './xml';

type Attributes = Record<string, number | string | undefined>;

/** The source of the sheet where only what changed is replaced. */
export function writeSheet(
  source: string,
  digitWidth: number,
  writing: RowsWriting,
): string {
  const { oldSheet, sheet } = writing;
  const root = parseXml(source, 'sheetData');
  const sheetData = findChild(root, 'sheetData');
  const edits: XmlEdit[] = [];
  const set = (name: string, text: string): void => {
    edits.push(setChild(root, WORKSHEET_ELEMENTS, name, text));
  };
  const rows = writeRows(sheetData ?? root, writing);

  if (rows !== undefined) {
    set('sheetData', serialize(`${root.prefix}sheetData`, [], rows));

    if (findChild(root, 'dimension')) {
      set(
        'dimension',
        serialize(
          `${root.prefix}dimension`,
          [['ref', getDimension(sheet)]],
          '',
        ),
      );
    }
  }
  // In the order of the format, as they may all be added at the same place.
  if (
    sheet.frozen.columns !== oldSheet.frozen.columns ||
    sheet.frozen.rows !== oldSheet.frozen.rows ||
    sheet.hasGridLines !== oldSheet.hasGridLines ||
    sheet.zoom !== oldSheet.zoom
  ) {
    edits.push(...writeView(root, sheet, oldSheet));
  }
  if (sheet.defaultColumnWidth !== oldSheet.defaultColumnWidth) {
    set(
      'sheetFormatPr',
      serialize(
        `${root.prefix}sheetFormatPr`,
        [
          [
            'defaultColWidth',
            toColumnWidth(sheet.defaultColumnWidth, digitWidth),
          ],
          ['defaultRowHeight', toRowHeight(sheet.defaultRowHeight)],
        ],
        '',
      ),
    );
  }
  if (sheet.columns !== oldSheet.columns) {
    set('cols', writeColumns(root, digitWidth, writing));
  }
  if (sheet.filter !== oldSheet.filter) {
    set('autoFilter', writeFilter(root, sheet.filter));
  }
  if (sheet.merges !== oldSheet.merges) {
    set('mergeCells', writeMerges(root, sheet.merges));
  }
  edits.push(...writeRules(root, writing));

  if (
    sheet.print &&
    sheet.print.headerFooter !== oldSheet.print?.headerFooter
  ) {
    set('headerFooter', writeHeaderFooter(root, sheet.print.headerFooter));
  }

  return editXml(source, edits);
}

function getDimension({ rows }: Sheet): string {
  const range: Range = {
    bottom: 0,
    left: Number.POSITIVE_INFINITY,
    right: 0,
    top: Number.POSITIVE_INFINITY,
  };

  rows.forEach(({ cells }, row) => {
    for (const column of cells.keys()) {
      range.bottom = Math.max(range.bottom, row);
      range.left = Math.min(range.left, column);
      range.right = Math.max(range.right, column);
      range.top = Math.min(range.top, row);
    }
  });
  return Number.isFinite(range.top) ? getRangeAddress(range) : 'A1';
}

function writeColumns(
  root: XmlNode,
  digitWidth: number,
  { changes, oldSheet, sheet, styles }: RowsWriting,
): string {
  const rawColumns = new Map<number, XmlNode>();
  const groups: { attributes: string; first: number; last: number }[] = [];
  const name = `${root.prefix}col`;

  findChild(root, 'cols')?.children.forEach((node) => {
    const { attributes } = node;
    const [range] = parseRanges(
      `A${attributes.get('min')}:A${attributes.get('max')}`,
    );

    for (let index = range.top; index <= range.bottom; index++) {
      rawColumns.set(index, node);
    }
  });

  [...sheet.columns]
    .sort(([a], [b]) => a - b)
    .forEach(([index, column]) => {
      const oldIndex = getOldIndex(index, 'column', changes) ?? -1;
      const oldColumn = oldSheet.columns.get(oldIndex);
      const attributes: Attributes = Object.fromEntries(
        rawColumns.get(oldIndex)?.attributes ?? [],
      );

      if (column.width !== oldColumn?.width || attributes.width === undefined) {
        attributes.width = toColumnWidth(
          column.width ?? sheet.defaultColumnWidth,
          digitWidth,
        );
        attributes.customWidth = 1;
        attributes.bestFit = undefined;
      }
      if (column.isHidden !== oldColumn?.isHidden) {
        attributes.hidden = column.isHidden ? 1 : undefined;
      }
      if (column.styleIndex !== oldColumn?.styleIndex) {
        attributes.style =
          styles.getIndex(column.styleIndex ?? 0, oldColumn?.styleIndex ?? 0) ||
          undefined;
      }
      const { max, min, ...others } = attributes;
      const text = serialize('', Object.entries(others));
      const group = groups.at(-1);

      if (group?.last === index - 1 && group.attributes === text) {
        group.last = index;
      } else {
        groups.push({ attributes: text, first: index, last: index });
      }
    });

  return groups.length === 0
    ? ''
    : serialize(
        `${root.prefix}cols`,
        [],
        groups
          .map(
            ({ attributes, first, last }) =>
              `<${name} min="${first + 1}" max="${last + 1}"${attributes.slice(1, -1)}/>`,
          )
          .join(''),
      );
}

function writeMerges({ prefix }: XmlNode, merges: readonly Range[]): string {
  return merges.length === 0
    ? ''
    : serialize(
        `${prefix}mergeCells`,
        [['count', merges.length]],
        merges
          .map((range) =>
            serialize(
              `${prefix}mergeCell`,
              [['ref', getRangeAddress(range)]],
              '',
            ),
          )
          .join(''),
      );
}

function writePane({ prefix }: XmlNode, { frozen }: Sheet): string {
  const { columns, rows } = frozen;

  if (columns === 0 && rows === 0) {
    return '';
  }
  return serialize(
    `${prefix}pane`,
    [
      ['xSplit', columns || undefined],
      ['ySplit', rows || undefined],
      ['topLeftCell', getAddress({ column: columns, row: rows })],
      [
        'activePane',
        rows === 0 ? 'topRight' : columns === 0 ? 'bottomLeft' : 'bottomRight',
      ],
      ['state', 'frozen'],
    ],
    '',
  );
}

function writeView(root: XmlNode, sheet: Sheet, oldSheet: Sheet): XmlEdit[] {
  const { prefix } = root;
  const view = findAll(root, 'sheetView').at(0);
  const showGridLines = sheet.hasGridLines ? undefined : 0;

  if (!view) {
    const content = serialize(
      `${prefix}sheetView`,
      [
        ['showGridLines', showGridLines],
        ['workbookViewId', 0],
        ...getZoomAttributes(new Map(), sheet.zoom),
      ],
      writePane(root, sheet),
    );

    return [
      setChild(
        root,
        WORKSHEET_ELEMENTS,
        'sheetViews',
        serialize(`${prefix}sheetViews`, [], content),
      ),
    ];
  }
  const isSameFrozen =
    sheet.frozen.columns === oldSheet.frozen.columns &&
    sheet.frozen.rows === oldSheet.frozen.rows;
  const attributes = new Map<string, number | string | undefined>(
    view.attributes,
  );

  if (sheet.hasGridLines !== oldSheet.hasGridLines) {
    attributes.set('showGridLines', showGridLines);
  }
  if (sheet.zoom !== oldSheet.zoom) {
    getZoomAttributes(view.attributes, sheet.zoom).forEach(([name, value]) =>
      attributes.set(name, value),
    );
  }
  if (isSameFrozen) {
    return [updateTag(view, attributes)];
  }
  attributes.set('topLeftCell', undefined);

  return [
    {
      end: view.end,
      start: view.start,
      text: serialize(
        `${prefix}sheetView`,
        attributes,
        // The selections of the previous panes are not kept.
        writePane(root, sheet) +
          view.children
            .filter(({ name }) => name === 'extLst')
            .map(getXml)
            .join(''),
      ),
    },
  ];
}
