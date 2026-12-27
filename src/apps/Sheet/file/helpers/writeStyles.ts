import { type Border, type CellStyle } from '../../types/CellStyle';
import { EMPTY_STYLES } from './emptyParts';
import { BUILT_IN_FORMATS } from './numberFormats';
import { SIDES } from './readStyles';
import {
  editXml,
  findChild,
  getXml,
  parseOpenRoot,
  parseXml,
  serialize,
  type XmlEdit,
  type XmlNode,
} from './xml';

export type StyleWriter = {
  /** Index in the file of the style of a conditional format. */
  addConditional: (style: Partial<CellStyle>) => number;
  /** Id in the file of a number format. */
  getFormatId: (format: string) => number;
  /**
   * Index in the file of a style given to a cell that had another one, whose
   * details that the app does not know are kept.
   */
  getIndex: (styleIndex: number, previousIndex: number) => number;
  /** Undefined if nothing was added. */
  getSource: () => string | undefined;
};

type Attributes = Record<string, number | string | undefined>;

/** Items of a list of the file, where the new ones are added at the end. */
type StyleList = {
  add: (item: string) => number;
  getEdits: () => XmlEdit[];
  items: readonly XmlNode[];
};

const FIRST_CUSTOM_FORMAT = 164;

/** Order that the format wants. */
const BORDER_SIDES = [
  ['left', 'start'],
  ['right', 'end'],
  ['top'],
  ['bottom'],
] as const;
const FONT_ELEMENTS = [
  'b',
  'i',
  'strike',
  'condense',
  'extend',
  'outline',
  'shadow',
  'u',
  'vertAlign',
  'sz',
  'color',
  'name',
  'family',
  'charset',
  'scheme',
];
const LISTS = [
  'numFmts',
  'fonts',
  'fills',
  'borders',
  'cellStyleXfs',
  'cellXfs',
  'dxfs',
];
const LISTS_AND_OTHERS = LISTS.toSpliced(-1, 0, 'cellStyles');

const EMPTY_ROOT = parseXml(EMPTY_STYLES);

const DASHED_BORDERS = ['dashed', 'mediumDashed'];
const SOLID_BORDERS = ['thin', 'medium', 'thick'];

export function createStyleWriter(
  source: string,
  styles: readonly CellStyle[],
  fileStyleCount: number,
): StyleWriter {
  const root = parseOpenRoot(source);
  const lists = Object.fromEntries(
    LISTS.map((name) => [name, createList(root, name)]),
  );
  const { borders, cellXfs, dxfs, fills, fonts, numFmts } = lists;
  let hasConditional = false;
  const indexes = new Map<string, number>();
  const formats = new Map([
    ...[...BUILT_IN_FORMATS].map(([id, code]) => [code, id] as const),
    ...numFmts.items.map(
      ({ attributes }) =>
        [
          attributes.get('formatCode') ?? '',
          Number(attributes.get('numFmtId')),
        ] as const,
    ),
  ]);

  const fileFormatCount = formats.size;

  const getFormatId = (format: string): number => {
    const id =
      formats.get(format) ??
      Math.max(FIRST_CUSTOM_FORMAT - 1, ...formats.values()) + 1;

    if (!formats.has(format)) {
      formats.set(format, id);
      numFmts.add(
        createElement(root, 'numFmt', { formatCode: format, numFmtId: id }),
      );
    }
    return id;
  };

  const addStyle = (style: CellStyle, previousIndex: number): number => {
    const previousStyle = styles[previousIndex];
    const previous = cellXfs.items.at(previousIndex);
    const attributes: Attributes = Object.fromEntries<number | string>(
      previous?.attributes ?? [
        ['numFmtId', 0],
        ['fontId', 0],
        ['fillId', 0],
        ['borderId', 0],
        ['xfId', 0],
      ],
    );
    const hasChanged = (...keys: (keyof CellStyle)[]): boolean =>
      keys.some(
        (key) =>
          JSON.stringify(style[key] || undefined) !==
          JSON.stringify(previousStyle[key] || undefined),
      );
    const getItem = (list: StyleList, name: string): undefined | XmlNode =>
      list.items.at(Number(attributes[name] ?? 0));
    const alignment = findChild(previous, 'alignment');
    let alignmentXml = alignment ? getXml(alignment) : '';

    if (hasChanged('format')) {
      attributes.numFmtId = getFormatId(style.format);
      attributes.applyNumberFormat = 1;
    }
    if (
      hasChanged(
        'color',
        'fontFamily',
        'fontSize',
        'isBold',
        'isItalic',
        'isStruck',
        'isUnderlined',
      )
    ) {
      attributes.fontId = fonts.add(
        writeFont(root, getItem(fonts, 'fontId'), style, hasChanged),
      );
      attributes.applyFont = 1;
    }
    if (hasChanged('fill')) {
      attributes.fillId = fills.add(writeFill(root, style.fill));
      attributes.applyFill = 1;
    }
    if (hasChanged('borderBottom', 'borderLeft', 'borderRight', 'borderTop')) {
      attributes.borderId = borders.add(
        writeBorders(root, getItem(borders, 'borderId'), style, hasChanged),
      );
      attributes.applyBorder = 1;
    }
    if (
      hasChanged('horizontal', 'indent', 'isWrapped', 'rotation', 'vertical')
    ) {
      const { horizontal, indent, isWrapped, rotation, vertical } = style;
      alignmentXml = createElement(root, 'alignment', {
        ...Object.fromEntries(alignment?.attributes ?? []),
        ...(hasChanged('horizontal') && { horizontal }),
        ...(hasChanged('indent') && { indent: indent || undefined }),
        ...(hasChanged('isWrapped') && {
          wrapText: isWrapped ? 1 : undefined,
        }),
        ...(hasChanged('rotation') && { textRotation: rotation }),
        ...(hasChanged('vertical') && {
          vertical: vertical === 'middle' ? 'center' : vertical,
        }),
      });
      attributes.applyAlignment = 1;
    }
    const others = previous?.children.filter(
      ({ name }) => name !== 'alignment',
    );

    return cellXfs.add(
      createElement(
        root,
        'xf',
        attributes,
        alignmentXml + (others?.map(getXml).join('') ?? ''),
      ),
    );
  };

  return {
    addConditional: (style) => {
      hasConditional = true;

      return dxfs.add(
        writeConditional(
          root,
          style,
          style.format === undefined ? undefined : getFormatId(style.format),
        ),
      );
    },
    getFormatId,
    getIndex: (styleIndex, previousIndex) => {
      if (styleIndex < fileStyleCount) {
        return styleIndex;
      }
      const key = `${styleIndex} ${previousIndex}`;
      const index =
        indexes.get(key) ?? addStyle(styles[styleIndex], previousIndex);
      indexes.set(key, index);

      return index;
    },
    getSource: () => {
      return indexes.size > 0 ||
        hasConditional ||
        formats.size > fileFormatCount
        ? editXml(
            root.source,
            Object.values(lists).flatMap(({ getEdits }) => getEdits()),
          )
        : undefined;
    },
  };
}

export function toFileColor(color: string): string {
  return `FF${color.slice(1).toUpperCase()}`;
}

function createElement(
  { prefix }: XmlNode,
  name: string,
  attributes: Attributes,
  content = '',
): string {
  return serialize(prefix + name, Object.entries(attributes), content);
}

function createList(root: XmlNode, name: string): StyleList {
  const node = findChild(root, name);
  const items = node?.children ?? [];
  const indexes = new Map<string, number>();
  // The first items are the default ones.
  const newItems =
    items.length > 0
      ? []
      : (findChild(EMPTY_ROOT, name)?.children.map(getXml) ?? []);

  [...items.map(getXml), ...newItems].forEach((xml, index) => {
    indexes.set(xml, indexes.get(xml) ?? index);
  });

  return {
    add: (item) => {
      const index = indexes.get(item) ?? items.length + newItems.length;

      if (!indexes.has(item)) {
        indexes.set(item, index);
        newItems.push(item);
      }
      return index;
    },
    getEdits: () => {
      if (newItems.length === 0) {
        return [];
      }
      const content = [...items.map(getXml), ...newItems].join('');
      const previous = root.children
        .filter((child) => LISTS_AND_OTHERS.includes(child.name))
        .filter(
          (child) =>
            LISTS_AND_OTHERS.indexOf(child.name) <
            LISTS_AND_OTHERS.indexOf(name),
        )
        .at(-1);

      return [
        {
          end: node?.end ?? previous?.end ?? root.contentStart,
          start: node?.start ?? previous?.end ?? root.contentStart,
          text: createElement(
            root,
            name,
            {
              ...Object.fromEntries(node?.attributes ?? []),
              count: items.length + newItems.length,
            },
            content,
          ),
        },
      ];
    },
    items,
  };
}

function writeBorder(root: XmlNode, name: string, border?: Border): string {
  if (!border) {
    return createElement(root, name, {});
  }
  const { color, kind, width } = border;
  const widths = kind === 'dashed' ? DASHED_BORDERS : SOLID_BORDERS;
  const style =
    kind === 'dotted' || kind === 'double'
      ? kind
      : widths[Math.min(widths.length, Math.max(1, Math.round(width))) - 1];

  return createElement(
    root,
    name,
    { style },
    createElement(root, 'color', { rgb: toFileColor(color) }),
  );
}

function writeBorders(
  root: XmlNode,
  previous: undefined | XmlNode,
  style: Partial<CellStyle>,
  hasChanged: (key: keyof CellStyle) => boolean,
): string {
  const sides = BORDER_SIDES.map(([name, strictName]) => {
    const node =
      findChild(previous, name) ??
      (strictName && findChild(previous, strictName));

    return node && !hasChanged(SIDES[name])
      ? getXml(node)
      : writeBorder(root, node?.name ?? name, style[SIDES[name]]);
  });
  const others =
    previous?.children.filter(({ name }) => !(name in SIDES)) ?? [];

  return createElement(
    root,
    'border',
    Object.fromEntries(previous?.attributes ?? []),
    [...sides, ...others.map(getXml)].join(''),
  );
}

/** Only what the style changes. The color of a plain fill is not where the cells have it. */
function writeConditional(
  root: XmlNode,
  style: Partial<CellStyle>,
  formatId: number | undefined,
): string {
  const { fill, format } = style;
  const isSet = (key: keyof CellStyle): boolean => style[key] !== undefined;
  const hasBorder = Object.values(SIDES).some(isSet);
  const hasFont = (
    ['color', 'isBold', 'isItalic', 'isStruck', 'isUnderlined'] as const
  ).some(isSet);

  return createElement(
    root,
    'dxf',
    {},
    [
      hasFont ? writeFont(root, undefined, style, isSet) : '',
      formatId === undefined
        ? ''
        : createElement(root, 'numFmt', {
            formatCode: format,
            numFmtId: formatId,
          }),
      fill
        ? createElement(
            root,
            'fill',
            {},
            createElement(
              root,
              'patternFill',
              {},
              createElement(root, 'bgColor', { rgb: toFileColor(fill) }),
            ),
          )
        : '',
      hasBorder ? writeBorders(root, undefined, style, isSet) : '',
    ].join(''),
  );
}

function writeFill(root: XmlNode, fill: string | undefined): string {
  return createElement(
    root,
    'fill',
    {},
    fill
      ? createElement(
          root,
          'patternFill',
          { patternType: 'solid' },
          createElement(root, 'fgColor', { rgb: toFileColor(fill) }) +
            createElement(root, 'bgColor', { indexed: 64 }),
        )
      : createElement(root, 'patternFill', { patternType: 'none' }),
  );
}

function writeFont(
  root: XmlNode,
  previous: undefined | XmlNode,
  style: Partial<CellStyle>,
  hasChanged: (key: keyof CellStyle) => boolean,
): string {
  const elements = new Map(
    previous?.children.map((child) => [child.name, getXml(child)]),
  );
  const set = (
    key: keyof CellStyle,
    name: string,
    attributes: Attributes | undefined,
  ): void => {
    if (hasChanged(key)) {
      elements.set(
        name,
        attributes ? createElement(root, name, attributes) : '',
      );
    }
  };
  const { color, fontFamily, fontSize } = style;

  set('isBold', 'b', style.isBold ? {} : undefined);
  set('isItalic', 'i', style.isItalic ? {} : undefined);
  set('isStruck', 'strike', style.isStruck ? {} : undefined);
  set('isUnderlined', 'u', style.isUnderlined ? {} : undefined);
  set('fontSize', 'sz', { val: fontSize });
  set('color', 'color', color ? { rgb: toFileColor(color) } : undefined);
  set('fontFamily', 'name', { val: fontFamily });
  // They describe the previous font, which wins over the name in Excel.
  set('fontFamily', 'family', undefined);
  set('fontFamily', 'charset', undefined);
  set('fontFamily', 'scheme', undefined);

  return createElement(
    root,
    'font',
    {},
    FONT_ELEMENTS.map((name) => elements.get(name) ?? '').join(''),
  );
}
