import { type CellStyle } from '../../types/CellStyle';
import {
  type ConditionalFormat,
  type ConditionalRule,
  type ScalePoint,
} from '../../types/ConditionalFormat';
import { type Range } from '../../types/Workbook';
import { type ColorReader } from './colors';
import { readFormula } from './fileFormulas';
import { getRangeAddress, parseRanges } from './ranges';
import { type StyleSheet } from './readStyles';
import { findAll, findChild, getText, isTrue, type XmlNode } from './xml';

const OPERATORS: Record<string, string> = {
  equal: '=',
  greaterThan: '>',
  greaterThanOrEqual: '>=',
  lessThan: '<',
  lessThanOrEqual: '<=',
  notEqual: '<>',
};

const POINT_TYPES = ['max', 'min', 'percent', 'percentile'] as const;

export function readConditionalFormats(
  root: XmlNode,
  styles: StyleSheet,
): ConditionalFormat[] {
  return findAll(root, 'conditionalFormatting')
    .flatMap((node) => {
      const ranges = parseRanges(
        node.attributes.get('sqref') ?? getText(findChild(node, 'sqref')),
      );

      return node.children.flatMap((child) => {
        const { attributes, name } = child;
        const priority = attributes.get('priority');
        // The extensions without priority only add details to another rule
        const rule =
          name === 'cfRule' && priority !== undefined && ranges.length > 0
            ? readRule(child, ranges, styles)
            : undefined;

        return rule
          ? {
              format: {
                ranges,
                rule,
                ...(isTrue(attributes.get('stopIfTrue')) && {
                  stopsNext: true,
                }),
              },
              priority: Number(priority),
            }
          : [];
      });
    })
    .sort((first, second) => first.priority - second.priority)
    .map(({ format }) => format);
}

function getFixedAddress(range: Range): string {
  return getRangeAddress(range).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2');
}

/** Nothing for the rules that are not made of a condition on each cell. */
function getRuleFormula(
  { attributes }: XmlNode,
  formulas: readonly string[],
  ranges: readonly Range[],
): string | undefined {
  const [{ left, top }] = ranges;
  const cell = getRangeAddress({ bottom: top, left, right: left, top });
  const range = ranges.length === 1 ? getFixedAddress(ranges[0]) : undefined;
  const [first, second] = formulas as (string | undefined)[];
  const operator = attributes.get('operator') ?? '';

  switch (attributes.get('type')) {
    case 'aboveAverage': {
      const isBelow = !isTrue(attributes.get('aboveAverage') ?? '1');
      const deviation = Number(attributes.get('stdDev') ?? 0);
      const comparison = `${isBelow ? '<' : '>'}${isTrue(attributes.get('equalAverage')) ? '=' : ''}`;
      const limit = deviation
        ? `AVERAGE(${range})${isBelow ? '-' : '+'}${deviation}*STDEVP(${range})`
        : `AVERAGE(${range})`;

      return range && `AND(ISNUMBER(${cell}),${cell}${comparison}${limit})`;
    }
    case 'cellIs': {
      if (operator === 'between') {
        return `AND(${cell}>=(${first}),${cell}<=(${second}))`;
      }
      if (operator === 'notBetween') {
        return `OR(${cell}<(${first}),${cell}>(${second}))`;
      }
      return operator in OPERATORS
        ? `${cell}${OPERATORS[operator]}(${first})`
        : undefined;
    }
    case 'duplicateValues':
    case 'uniqueValues': {
      const count = ranges
        .map((area) => `COUNTIF(${getFixedAddress(area)},${cell})`)
        .join('+');
      const comparison =
        attributes.get('type') === 'uniqueValues' ? '=1' : '>1';

      return `AND(${cell}<>"",${count}${comparison})`;
    }
    case 'top10': {
      const rank = Number(attributes.get('rank') ?? 10);
      const count = isTrue(attributes.get('percent'))
        ? `MAX(1,INT(COUNT(${range})*${rank}%))`
        : `MIN(${rank},COUNT(${range}))`;
      const isBottom = isTrue(attributes.get('bottom'));

      return (
        range &&
        `AND(ISNUMBER(${cell}),${cell}${isBottom ? '<=SMALL' : '>=LARGE'}(${range},${count}))`
      );
    }
    default:
      // The files give the formula of all the others.
      return first;
  }
}

function hidesValue({ attributes }: XmlNode): boolean {
  return !isTrue(attributes.get('showValue') ?? '1');
}

function readColorScale(
  scale: XmlNode,
  readColor: ColorReader,
): ConditionalRule | undefined {
  const colors = scale.children.filter(({ name }) => name === 'color');
  const points = readPoints(scale, (_, index) => ({
    color: readColor(colors[index]) ?? '#ffffff',
  }));

  return points && points.length >= 2 && points.length === colors.length
    ? { points, type: 'colorScale' }
    : undefined;
}

/** Nothing if one of them is not known. */
function readPoints<T>(
  scale: XmlNode,
  readDetails: (point: XmlNode, index: number) => T,
): (ScalePoint & T)[] | undefined {
  const nodes = scale.children.filter(({ name }) => name === 'cfvo');
  const points = nodes.flatMap((point, index) => {
    const type = point.attributes.get('type') ?? '';
    const text = (
      point.attributes.get('val') ?? getText(findChild(point, 'f'))
    ).trim();
    const knownType =
      type === 'num' || type === 'formula'
        ? ('number' as const)
        : POINT_TYPES.find((pointType) => pointType === type);

    return knownType
      ? {
          ...readDetails(point, index),
          type: knownType,
          ...(text !== '' &&
            (Number.isNaN(Number(text))
              ? { formula: readFormula(text) }
              : { value: Number(text) })),
        }
      : [];
  });

  return points.length === nodes.length ? points : undefined;
}

function readRule(
  node: XmlNode,
  ranges: readonly Range[],
  { conditional, readColor, readConditional }: StyleSheet,
): ConditionalRule | undefined {
  const scale = findChild(node, 'colorScale');
  const bar = findChild(node, 'dataBar');
  const icons = findChild(node, 'iconSet');

  if (scale) {
    return readColorScale(scale, readColor);
  }
  if (bar) {
    const color =
      readColor(findChild(bar, 'color')) ??
      readColor(findChild(bar, 'fillColor'));

    return color
      ? { color, hidesValue: hidesValue(bar), type: 'dataBar' }
      : undefined;
  }
  if (icons) {
    const points = readPoints(icons, ({ attributes }) => ({
      isExcluded: !isTrue(attributes.get('gte') ?? '1'),
    }));

    return (
      points && {
        hidesValue: hidesValue(icons),
        isReversed: isTrue(icons.attributes.get('reverse')),
        name: icons.attributes.get('iconSet') ?? '3TrafficLights1',
        points,
        type: 'iconSet',
      }
    );
  }
  const ownStyle = findChild(node, 'dxf');
  const style = ownStyle
    ? readConditional(ownStyle)
    : (conditional[Number(node.attributes.get('dxfId'))] as
        Partial<CellStyle> | undefined);

  if (!style) {
    return undefined;
  }
  const formulas = node.children
    .filter(({ name }) => name === 'formula' || name === 'f')
    .map((formula) => readFormula(getText(formula)));
  const formula = getRuleFormula(node, formulas, ranges);

  return formula ? { formula, style, type: 'formula' } : undefined;
}
