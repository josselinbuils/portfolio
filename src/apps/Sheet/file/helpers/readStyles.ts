import { createPivotStyle } from '../../pivots/createPivotStyle';
import { type Border, type CellStyle } from '../../types/CellStyle';
import { type TableStyle } from '../../types/TableStyle';
import { createBuiltInTableStyle } from './builtInTableStyles';
import { type ColorReader, createColorReader, mixColors } from './colors';
import { BUILT_IN_FORMATS } from './numberFormats';
import { findChild, isTrue, parseXml, type XmlNode } from './xml';

export type StyleSheet = {
  cells: CellStyle[];
  /** Of the conditional formats, by their index. */
  conditional: Partial<CellStyle>[];
  /** Codes of the number formats, by their id. */
  formats: ReadonlyMap<number, string>;
  readColor: ColorReader;
  /** Of a conditional format that has its own style instead of an index. */
  readConditional: (node: XmlNode) => Partial<CellStyle>;
  /** Style of the tables, by name. */
  readTableStyle: (name: string) => TableStyle | undefined;
};

const DEFAULT_STYLE: CellStyle = {
  fontFamily: 'Calibri',
  fontSize: 11,
  format: 'General',
  vertical: 'bottom',
};

export const SIDES = {
  bottom: 'borderBottom',
  end: 'borderRight',
  left: 'borderLeft',
  right: 'borderRight',
  start: 'borderLeft',
  top: 'borderTop',
} as const;

const BORDERS: Record<string, Pick<Border, 'kind' | 'width'>> = {
  dashDot: { kind: 'dashed', width: 1 },
  dashDotDot: { kind: 'dashed', width: 1 },
  dashed: { kind: 'dashed', width: 1 },
  dotted: { kind: 'dotted', width: 1 },
  double: { kind: 'double', width: 3 },
  hair: { kind: 'dotted', width: 1 },
  medium: { kind: 'solid', width: 2 },
  mediumDashDot: { kind: 'dashed', width: 2 },
  mediumDashDotDot: { kind: 'dashed', width: 2 },
  mediumDashed: { kind: 'dashed', width: 2 },
  slantDashDot: { kind: 'dashed', width: 2 },
  thick: { kind: 'solid', width: 3 },
  thin: { kind: 'solid', width: 1 },
};

const HORIZONTALS: Record<string, CellStyle['horizontal']> = {
  center: 'center',
  centerContinuous: 'center',
  distributed: 'center',
  fill: 'left',
  justify: 'left',
  left: 'left',
  right: 'right',
};

/** Share of the color of the pattern, the others are half of it. */
const PATTERNS: Record<string, number> = {
  darkGray: 0.75,
  gray125: 0.125,
  gray0625: 0.0625,
  lightGray: 0.25,
  solid: 1,
};

const VERTICALS: Record<string, CellStyle['vertical']> = {
  center: 'middle',
  distributed: 'middle',
  justify: 'top',
  top: 'top',
};

export function readStyles(
  styles: string | undefined,
  theme: string | undefined,
): StyleSheet {
  const root = styles ? parseXml(styles) : undefined;
  const readColor = createColorReader(root, theme);
  const getItems = (name: string): XmlNode[] =>
    findChild(root, name)?.children ?? [];
  const formats = new Map([
    ...BUILT_IN_FORMATS,
    ...getItems('numFmts').map(readFormat),
  ]);
  const fonts = getItems('fonts').map((node) => readFont(node, readColor));
  const fills = getItems('fills').map((node) => readFill(node, readColor));
  const borders = getItems('borders').map((node) =>
    readBorders(node, readColor),
  );
  const cells = getItems('cellXfs').map((node): CellStyle => {
    const getId = (name: string): number =>
      Number(node.attributes.get(name) ?? 0);

    return {
      ...DEFAULT_STYLE,
      ...removeUnset(fonts.at(getId('fontId'))),
      ...removeUnset({ fill: fills.at(getId('fillId')) }),
      ...borders.at(getId('borderId')),
      ...readAlignment(findChild(node, 'alignment')),
      format: formats.get(getId('numFmtId')) ?? DEFAULT_STYLE.format,
    };
  });

  const readConditional = (node: XmlNode): Partial<CellStyle> => {
    const border = findChild(node, 'border');
    const fill = findChild(node, 'fill');
    const font = findChild(node, 'font');
    const format = findChild(node, 'numFmt');

    return {
      ...(font && readFont(font, readColor)),
      ...(fill && removeUnset({ fill: readFill(fill, readColor, true) })),
      ...(border && readBorders(border, readColor)),
      ...(format && { format: readFormat(format)[1] }),
    };
  };

  const conditional = getItems('dxfs').map(readConditional);

  return {
    cells: cells.length > 0 ? cells : [DEFAULT_STYLE],
    conditional,
    formats,
    readColor,
    readConditional,
    readTableStyle: (name) => {
      const node = getItems('tableStyles').find(
        ({ attributes }) => attributes.get('name') === name,
      );

      return node
        ? (Object.fromEntries(
            node.children.map(({ attributes }) => [
              attributes.get('type'),
              conditional[Number(attributes.get('dxfId'))],
            ]),
          ) as TableStyle)
        : (createBuiltInTableStyle(name, readColor) ??
            createPivotStyle(name, readColor));
    },
  };
}

function readAlignment(node: undefined | XmlNode): Partial<CellStyle> {
  const attributes = node?.attributes;

  return removeUnset({
    horizontal: HORIZONTALS[attributes?.get('horizontal') ?? ''],
    indent: Number(attributes?.get('indent') ?? 0) || undefined,
    isWrapped: isTrue(attributes?.get('wrapText')),
    rotation: Number(attributes?.get('textRotation') ?? 0) || undefined,
    vertical: VERTICALS[attributes?.get('vertical') ?? ''] ?? 'bottom',
  });
}

function readBorders(
  node: XmlNode,
  readColor: ColorReader,
): Partial<CellStyle> {
  return Object.fromEntries(
    node.children.flatMap((side) => {
      const border = BORDERS[side.attributes.get('style') ?? ''] as
        (typeof BORDERS)[string] | undefined;
      const key = SIDES[side.name as keyof typeof SIDES] as string | undefined;

      return border && key
        ? [
            [
              key,
              {
                color: readColor(findChild(side, 'color')) ?? '#000000',
                ...border,
              },
            ],
          ]
        : [];
    }),
  );
}

/** The solid fills of the conditional formats have their color in the background. */
function readFill(
  node: XmlNode,
  readColor: ColorReader,
  isConditional = false,
): string | undefined {
  const gradientStop = findChild(node, 'gradientFill')?.children.at(0);

  if (gradientStop) {
    return readColor(findChild(gradientStop, 'color'));
  }
  const pattern = findChild(node, 'patternFill');
  const type =
    pattern?.attributes.get('patternType') ??
    (isConditional ? 'solid' : 'none');
  const background = readColor(findChild(pattern, 'bgColor'));
  const foreground = readColor(findChild(pattern, 'fgColor'));

  if (type === 'none') {
    return undefined;
  }
  if (type === 'solid') {
    return isConditional
      ? (background ?? foreground)
      : (foreground ?? '#000000');
  }
  return mixColors(
    foreground ?? '#000000',
    background ?? '#ffffff',
    PATTERNS[type] ?? 0.5,
  );
}

function readFont(node: XmlNode, readColor: ColorReader): Partial<CellStyle> {
  const isSet = (name: string): boolean | undefined => {
    const value = findChild(node, name)?.attributes.get('val') ?? '1';

    return findChild(node, name) && !['0', 'false', 'none'].includes(value);
  };
  const getValue = (name: string): string | undefined =>
    findChild(node, name)?.attributes.get('val');
  const colorNode = findChild(node, 'color');
  const color = readColor(colorNode);
  const size = Number(getValue('sz') ?? 0);

  return Object.fromEntries(
    Object.entries({
      // The black of the theme is the default color.
      color:
        color === '#000000' && !colorNode?.attributes.has('rgb')
          ? undefined
          : color,
      fontFamily: getValue('name'),
      fontSize: size || undefined,
      isBold: isSet('b'),
      isItalic: isSet('i'),
      isStruck: isSet('strike'),
      isUnderlined: isSet('u'),
    }).filter(([, value]) => value !== undefined),
  );
}

function readFormat(node: XmlNode): [number, string] {
  return [
    Number(node.attributes.get('numFmtId')),
    node.attributes.get('formatCode') ?? DEFAULT_STYLE.format,
  ];
}

/** Without the properties that are missing or false. */
function removeUnset<T extends object>(style: T | undefined): Partial<T> {
  return Object.fromEntries(
    Object.entries(style ?? {}).filter(([, value]) => value),
  ) as Partial<T>;
}
