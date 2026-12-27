import { changeLightness, mixColors } from '../../file/helpers/colors';
import { toDrawingPixels } from '../../file/helpers/units';
import { findChild, type XmlNode } from '../../file/helpers/xml';
import { type Theme } from '../../types/Theme';
import { type ChartFont, type Paint, type Shape, type Stroke } from '../types';

const ALIASES: Record<string, string> = {
  bg1: 'lt1',
  bg2: 'lt2',
  tx1: 'dk1',
  tx2: 'dk2',
};
/** In widths of the line. */
const DASHES: Record<string, readonly number[]> = {
  dash: [4, 3],
  dashDot: [4, 3, 1, 3],
  dot: [1, 3],
  lgDash: [8, 3],
  lgDashDot: [8, 3, 1, 3],
  lgDashDotDot: [8, 3, 1, 3, 1, 3],
  sysDash: [3, 1],
  sysDashDot: [3, 1, 1, 1],
  sysDashDotDot: [3, 1, 1, 1, 1, 1],
  sysDot: [1, 1],
};
const PRESET_COLORS: Record<string, string> = {
  black: '#000000',
  blue: '#0000ff',
  gray: '#808080',
  green: '#008000',
  orange: '#ffa500',
  red: '#ff0000',
  white: '#ffffff',
  yellow: '#ffff00',
};
/** Of the attributes that are shares. */
const WHOLE = 100_000;

export function readColor(
  node: undefined | XmlNode,
  { colors }: Theme,
): string | undefined {
  const value = node?.attributes.get('val') ?? '';
  const values: Record<string, string | undefined> = {
    prstClr: PRESET_COLORS[value],
    schemeClr: colors[ALIASES[value] ?? value],
    srgbClr: `#${value.toLowerCase()}`,
    sysClr: `#${node?.attributes.get('lastClr')?.toLowerCase() ?? ''}`,
  };
  const color = values[node?.name ?? ''];

  if (!node || !color || !/^#[\da-f]{6}$/.test(color)) {
    return undefined;
  }
  let alpha = '';

  return (
    node.children.reduce((result, { attributes, name }) => {
      const share = Number(attributes.get('val') ?? 0) / WHOLE;

      switch (name) {
        case 'alpha':
          alpha = Math.round(share * 255)
            .toString(16)
            .padStart(2, '0');
          return result;
        case 'lumMod':
          return changeLightness(result, (lightness) => lightness * share);
        case 'lumOff':
          return changeLightness(result, (lightness) => lightness + share);
        case 'shade':
          return mixColors(result, '#000000', share);
        case 'tint':
          return mixColors(result, '#ffffff', share);
        default:
          return result;
      }
    }, color) + alpha
  );
}

/** Of the first text of an element, over the one around it. */
export function readFont(
  properties: undefined | XmlNode,
  theme: Theme,
  parent: ChartFont,
): ChartFont {
  if (!properties) {
    return parent;
  }
  const { attributes } = properties;
  const typeface = findChild(properties, 'latin')?.attributes.get('typeface');
  const readFlag = (name: string, other?: boolean): boolean | undefined =>
    attributes.has(name)
      ? ['1', 'true'].includes(attributes.get(name) ?? '')
      : other;

  return {
    color: readPaint(properties, theme) ?? parent.color,
    fontFamily: typeface
      ? typeface.startsWith('+')
        ? theme.fonts[typeface.startsWith('+mj') ? 'major' : 'minor']
        : typeface
      : parent.fontFamily,
    fontSize: Number(attributes.get('sz') ?? 0) / 100 || parent.fontSize,
    isBold: readFlag('b', parent.isBold),
    isItalic: readFlag('i', parent.isItalic),
  };
}

/** From the properties of a shape. */
export function readShape(node: undefined | XmlNode, theme: Theme): Shape {
  return {
    fill: readPaint(node, theme),
    stroke: readStroke(findChild(node, 'ln'), theme),
  };
}

function readPaint(node: undefined | XmlNode, theme: Theme): Paint {
  for (const child of node?.children ?? []) {
    switch (child.name) {
      case 'gradFill':
        return readColor(
          findChild(child, 'gsLst')?.children.at(0)?.children.at(0),
          theme,
        );
      case 'noFill':
        return null;
      case 'pattFill':
        return readColor(findChild(child, 'fgClr')?.children.at(0), theme);
      case 'solidFill':
        return readColor(child.children.at(0), theme);
    }
  }
  return undefined;
}

function readStroke(node: undefined | XmlNode, theme: Theme): Stroke {
  const dash = findChild(node, 'prstDash')?.attributes.get('val') ?? '';
  const width = node?.attributes.get('w');

  return {
    color: readPaint(node, theme),
    dash: DASHES[dash],
    width:
      width === undefined
        ? undefined
        : Math.max(toDrawingPixels(Number(width)), 1),
  };
}
