import {
  findAll,
  findChild,
  getText,
  isTrue,
  type XmlNode,
} from '../../file/helpers/xml';
import { type Theme } from '../../types/Theme';
import { type ChartFont } from '../types';
import { readFont } from './readShape';

/** Of a series, whatever a damaged file says. */
export const POINTS_MAX = 100_000;

export function findChildren(
  node: undefined | XmlNode,
  name: string,
): XmlNode[] {
  return node?.children.filter((child) => child.name === name) ?? [];
}

export function getCachedNumber(text: string): number | undefined {
  const value = Number(text);

  return text === '' || Number.isNaN(value) ? undefined : value;
}

export function getNumber(
  node: undefined | XmlNode,
  name: string,
): number | undefined {
  const value = getValue(node, name);

  return value === undefined || value === '' ? undefined : Number(value);
}

export function getValue(
  node: undefined | XmlNode,
  name: string,
): string | undefined {
  return findChild(node, name)?.attributes.get('val');
}

/** An element without a value is true. */
export function isOn(
  node: undefined | XmlNode,
  name: string,
  defaultValue = false,
): boolean {
  const child = findChild(node, name);

  return child ? isTrue(child.attributes.get('val') ?? '1') : defaultValue;
}

/** Undefined for the one of the cells. */
export function readFormat(node: undefined | XmlNode): string | undefined {
  const format = findChild(node, 'numFmt')?.attributes;

  return isTrue(format?.get('sourceLinked'))
    ? undefined
    : format?.get('formatCode');
}

/** Of a text from its usual place, in shares of the size of the chart. */
export function readOffset(node: undefined | XmlNode): {
  x: number;
  y: number;
} {
  const layout = findChild(findChild(node, 'layout'), 'manualLayout');
  const read = (name: 'x' | 'y'): number =>
    getValue(layout, `${name}Mode`) === 'edge'
      ? 0
      : (getNumber(layout, name) ?? 0);

  return { x: read('x'), y: read('y') };
}

export function readRichFont(
  node: XmlNode,
  theme: Theme,
  font: ChartFont,
): ChartFont {
  const run = findAll(node, 'r').at(0);

  return readFont(
    findChild(run, 'rPr'),
    theme,
    readFont(findAll(node, 'defRPr').at(0), theme, font),
  );
}

export function readRichText(node: XmlNode): string {
  return findChildren(node, 'p')
    .map((line) =>
      line.children
        .map((child) =>
          child.name === 'br' ? '\n' : getText(findChild(child, 't')),
        )
        .join(''),
    )
    .join('\n');
}

/** From the properties of a text. */
export function readTextFont(
  node: undefined | XmlNode,
  theme: Theme,
  font: ChartFont,
): ChartFont {
  return node ? readFont(findAll(node, 'defRPr').at(0), theme, font) : font;
}
