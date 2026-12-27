import { type ComparisonOperator } from '../../types/ConditionalFormat';
import { type RangeRule } from '../../types/RangeRule';
import { type Range, type StructureChange } from '../../types/Workbook';
import { moveRange } from './changes';
import { getRangeAddress, parseRanges } from './ranges';
import {
  escapeXml,
  findChild,
  getText,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from './xml';

/** Elements that cannot be left empty. */
const CONTAINERS = [
  'conditionalFormatting',
  'conditionalFormattings',
  'dataValidations',
  'ext',
  'extLst',
];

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

/** What the rules of the file have become, by their place, as the ones without any cell left are gone. */
export function findOrigins<T>(
  nodes: readonly T[],
  oldRules: readonly RangeRule<unknown>[],
  changes: readonly StructureChange[],
): Map<number, T> {
  const goneOrigins = new Set(
    oldRules
      .filter(({ ranges }) =>
        ranges.every((range) => moveRange(range, changes) === undefined),
      )
      .map(({ origin }) => origin),
  );
  let origin = 0;

  return new Map(
    nodes.map((node) => {
      while (goneOrigins.has(origin)) {
        origin++;
      }
      return [origin++, node];
    }),
  );
}

/** The extensions have them in a child. */
export function getNodeRanges(node: XmlNode): Range[] {
  return parseRanges(
    node.attributes.get('sqref') ?? getText(findChild(node, 'sqref')),
  );
}

/** Removes some elements, and the lists that would be left empty. */
export function getRemovals(
  root: XmlNode,
  removedNodes: ReadonlySet<XmlNode>,
): XmlEdit[] {
  return root.children.flatMap((node) =>
    isRemoved(node, removedNodes)
      ? [{ end: node.end, start: node.start, text: '' }]
      : getRemovals(node, removedNodes),
  );
}

export function isRemoved(
  node: XmlNode,
  removedNodes: ReadonlySet<XmlNode>,
): boolean {
  const children = node.children.filter(({ name }) => name !== 'sqref');

  return (
    removedNodes.has(node) ||
    (CONTAINERS.includes(node.name) &&
      children.length > 0 &&
      children.every((child) => isRemoved(child, removedNodes)))
  );
}

export function readOperator({
  attributes,
}: XmlNode): ComparisonOperator | undefined {
  return OPERATORS.find((item) => item === attributes.get('operator'));
}

export function setNodeRanges(
  node: XmlNode,
  ranges: readonly Range[],
): XmlEdit {
  const child = findChild(node, 'sqref');
  const text = toSqref(ranges);

  return child
    ? { end: child.contentEnd, start: child.contentStart, text }
    : updateTag(node, [['sqref', text]]);
}

export function setText(node: XmlNode, text: string): XmlEdit {
  return {
    end: node.contentEnd,
    start: node.contentStart,
    text: escapeXml(text),
  };
}

export function toSqref(ranges: readonly Range[]): string {
  return ranges.map(getRangeAddress).join(' ');
}
