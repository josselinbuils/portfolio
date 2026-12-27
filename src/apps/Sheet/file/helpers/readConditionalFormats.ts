import { getAddress } from '../../formulas/addresses';
import { quoteText } from '../../formulas/getRuleFormula';
import { type CellStyle } from '../../types/CellStyle';
import {
  type ComparisonOperator,
  type ConditionalFormat,
  type ConditionalRule,
  type ScalePoint,
} from '../../types/ConditionalFormat';
import { type Range } from '../../types/Workbook';
import { type ColorReader } from './colors';
import { readFormula } from './fileFormulas';
import { getRangeAddress } from './ranges';
import { type StyleSheet } from './readStyles';
import { getNodeRanges } from './ruleNodes';
import { findAll, findChild, getText, isTrue, type XmlNode } from './xml';

/** Kinds that only have a formula here. */
const LABELS: Record<string, string> = {
  aboveAverage: 'Compared with the average',
  containsBlanks: 'Blank',
  containsErrors: 'Error',
  notContainsBlanks: 'Not blank',
  notContainsErrors: 'Not an error',
  timePeriod: 'Date',
};
const OPERATORS: readonly ComparisonOperator[] = [
  'between',
  'equal',
  'greaterThan',
  'greaterThanOrEqual',
  'lessThan',
  'lessThanOrEqual',
  'notBetween',
  'notEqual',
];
const POINT_TYPES = ['max', 'min', 'percent', 'percentile'] as const;

/** All the rules of a sheet, in the order of the file. */
export function getRuleNodes(
  root: XmlNode,
): { group: XmlNode; node: XmlNode }[] {
  return findAll(root, 'conditionalFormatting').flatMap((group) =>
    group.children
      .filter(
        ({ attributes, name }) =>
          // The extensions without priority only add details to another rule
          name === 'cfRule' && attributes.has('priority'),
      )
      .map((node) => ({ group, node })),
  );
}

export function readConditionalFormats(
  root: XmlNode,
  styles: StyleSheet,
): ConditionalFormat[] {
  return getRuleNodes(root)
    .flatMap(({ group, node }, origin) => {
      const { attributes } = node;
      const ranges = getNodeRanges(group);

      return ranges.length > 0
        ? {
            format: {
              origin,
              ranges,
              rule: readRule(node, ranges, styles) ?? {
                type: 'unknown' as const,
              },
              ...(isTrue(attributes.get('stopIfTrue')) && { stopsNext: true }),
            },
            priority: Number(attributes.get('priority')),
          }
        : [];
    })
    .sort((first, second) => first.priority - second.priority)
    .map(({ format }) => format);
}

/** Excel compares each cell with the average of all the ranges. */
function getAverageFormula(
  { attributes }: XmlNode,
  ranges: readonly Range[],
): string {
  const [{ left, top }] = ranges;
  const cell = getAddress({ column: left, row: top });
  const cells = ranges
    .map((range) =>
      getRangeAddress(range).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2'),
    )
    .join(',');
  const isBelow = !isTrue(attributes.get('aboveAverage') ?? '1');
  const deviation = Number(attributes.get('stdDev') ?? 0);
  const comparison = `${isBelow ? '<' : '>'}${isTrue(attributes.get('equalAverage')) ? '=' : ''}`;
  const limit = deviation
    ? `AVERAGE(${cells})${isBelow ? '-' : '+'}${deviation}*STDEVP(${cells})`
    : `AVERAGE(${cells})`;

  return `AND(ISNUMBER(${cell}),${cell}${comparison}${limit})`;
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

function readCondition(
  node: XmlNode,
  formulas: readonly string[],
  ranges: readonly Range[],
  style: Partial<CellStyle>,
): ConditionalRule | undefined {
  const { attributes } = node;
  const type = attributes.get('type') ?? '';
  const [formula = ''] = formulas;

  switch (type) {
    case 'aboveAverage':
      return {
        formula: getAverageFormula(node, ranges),
        label: LABELS[type],
        style,
        type: 'formula',
      };
    case 'beginsWith':
    case 'containsText':
    case 'endsWith':
    case 'notContainsText': {
      const text = attributes.get('text') ?? '';

      // Otherwise the text comes from a cell
      return text !== '' && formula.includes(quoteText(text))
        ? { operator: type, style, text, type: 'text' }
        : formula
          ? { formula, label: 'Text', style, type: 'formula' }
          : undefined;
    }
    case 'cellIs': {
      const operator = OPERATORS.find(
        (item) => item === attributes.get('operator'),
      );

      return operator && formulas.length >= (/between/i.test(operator) ? 2 : 1)
        ? { formulas, operator, style, type: 'comparison' }
        : undefined;
    }
    case 'duplicateValues':
    case 'uniqueValues':
      return { isUnique: type === 'uniqueValues', style, type: 'duplicates' };
    case 'top10':
      return {
        count: Number(attributes.get('rank') ?? 10),
        isBottom: isTrue(attributes.get('bottom')),
        isPercent: isTrue(attributes.get('percent')),
        style,
        type: 'rank',
      };
    default:
      return formula
        ? {
            formula,
            ...(type !== 'expression' && { label: LABELS[type] ?? 'Other' }),
            style,
            type: 'formula',
          }
        : undefined;
  }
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
      ? {
          color,
          ...(!findAll(bar, 'cfvo').every(({ attributes }) =>
            /^(?:auto)?(?:max|min)$/i.test(attributes.get('type') ?? ''),
          ) && { hasLimits: true }),
          hidesValue: hidesValue(bar),
          type: 'dataBar',
        }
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
    : ((conditional[Number(node.attributes.get('dxfId'))] as
        Partial<CellStyle> | undefined) ?? {});
  const formulas = node.children
    .filter(({ name }) => name === 'formula' || name === 'f')
    .map((formula) => readFormula(getText(formula)));

  return readCondition(node, formulas, ranges, style);
}
