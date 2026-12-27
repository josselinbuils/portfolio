import {
  findAll,
  findChild,
  getPrefixedAttribute,
  isTrue,
  type XmlNode,
} from '../../../file/helpers/xml';
import { isAddedGroup } from '../../dateGroups';
import {
  type FileField,
  getFieldIndexes,
  isFalse,
  VALUES_FIELD,
} from './readFields';

const CALCULATIONS = ['average', 'count', 'max', 'min', 'sum'];

/** What the app does not understand in a pivot table, if anything. */
export function findPivotLimit(
  table: XmlNode,
  cache: XmlNode,
  fields: readonly FileField[],
): string | undefined {
  const cacheFields = findChild(cache, 'cacheFields')?.children ?? [];
  const dataFields = findChild(table, 'dataFields')?.children ?? [];
  const source = findChild(findChild(cache, 'cacheSource'), 'worksheetSource');
  const extensions = [
    'pivotTableDefinition',
    'pivotField',
    'dataField',
  ].flatMap((name) =>
    findAll(table, name).filter(({ prefix }) => prefix !== table.prefix),
  );
  const rows = getFieldIndexes(table, 'rowFields');
  const columns = getFieldIndexes(table, 'colFields');
  const filters = getFieldIndexes(table, 'pageFields');
  const getNodes = (indexes: readonly number[]): XmlNode[] =>
    indexes
      .filter((index) => index !== VALUES_FIELD)
      .map((index) => fields[index].node);
  const lineNodes = [...getNodes(rows), ...getNodes(columns)];
  const groupNodes = [
    ...getNodes(rows).slice(0, -1),
    ...getNodes(columns).slice(0, -1),
  ];
  const nodes = [...lineNodes, ...getNodes(filters)];
  const getItems = (node: XmlNode): XmlNode[] =>
    findChild(node, 'items')?.children ?? [];

  if (!source || getPrefixedAttribute(source, 'id') !== undefined) {
    return 'a source out of this file';
  }
  if (
    findChild(cache, 'calculatedItems') ||
    nodes.flatMap(getItems).some((item) => isSet(item, 'f')) ||
    cacheFields.some(
      (node) =>
        node.attributes.has('formula') ||
        (isFalse(node.attributes.get('databaseField')) &&
          !findChild(node, 'fieldGroup')),
    )
  ) {
    return 'calculated fields';
  }
  if (
    cacheFields.some(
      (node, index) =>
        findChild(node, 'fieldGroup')?.children.length && !fields[index].group,
    )
  ) {
    return 'other groups than years, quarters, months and days';
  }
  if (
    dataFields.some(({ attributes }) => {
      const { group } = fields[Number(attributes.get('fld'))];

      return group && isAddedGroup(group);
    })
  ) {
    return 'calculations on its groups of dates';
  }
  if (
    findChild(table, 'filters') ||
    nodes.some((node) => isSet(node, 'measureFilter'))
  ) {
    return 'filters on its labels or its numbers';
  }
  if (findChild(table, 'conditionalFormats')) {
    return 'its own conditional formats';
  }
  if (nodes.some((node) => findChild(node, 'autoSortScope'))) {
    return 'an order that depends on its numbers';
  }
  if (rows.includes(VALUES_FIELD)) {
    return 'its values in rows';
  }
  if (
    dataFields.some(
      ({ attributes }) =>
        !CALCULATIONS.includes(attributes.get('subtotal') ?? 'sum') ||
        (attributes.get('showDataAs') ?? 'normal') !== 'normal',
    ) ||
    extensions.some(({ attributes }) => attributes.has('pivotShowAs')) ||
    lineNodes.some(hasOwnSubtotals)
  ) {
    return 'other calculations than a sum, a count, an average, a minimum or a maximum';
  }
  if (
    groupNodes
      .flatMap(getItems)
      .some(({ attributes }) => isFalse(attributes.get('sd')))
  ) {
    return 'closed groups';
  }
  if (
    nodes.flatMap(getItems).some(({ attributes }) => attributes.has('n')) ||
    nodes.some(({ attributes }) => attributes.has('subtotalCaption'))
  ) {
    return 'its own names for its labels';
  }
  if (
    (columns.includes(VALUES_FIELD) && columns.at(-1) !== VALUES_FIELD) ||
    lineNodes.some((node) => isSet(node, 'insertBlankRow')) ||
    lineNodes.some(({ attributes }) => !isFalse(attributes.get('showAll'))) ||
    extensions.some((node) => isSet(node, 'fillDownLabels')) ||
    isMixed(lineNodes, 'compact') ||
    isMixed(getNodes(rows), 'outline') ||
    isMixed(getNodes(rows).slice(0, -1), 'subtotalTop') ||
    ['gridDropZones', 'mergeItem', 'showError', 'subtotalHiddenItems'].some(
      (name) => isSet(table, name),
    ) ||
    isFalse(table.attributes.get('showHeaders')) ||
    (Number(table.attributes.get('pageWrap') ?? 0) > 0 && filters.length > 1)
  ) {
    return 'a layout that this app cannot make';
  }
  return undefined;
}

/** Such as an average of its groups under the sums. */
function hasOwnSubtotals({ attributes }: XmlNode): boolean {
  return attributes
    .entries()
    .some(
      ([name, value]) =>
        name.endsWith('Subtotal') &&
        name !== 'defaultSubtotal' &&
        isTrue(value),
    );
}

/** Whether an attribute, which is true by default, is not the same for all the fields. */
function isMixed(nodes: readonly XmlNode[], name: string): boolean {
  return (
    new Set(nodes.map(({ attributes }) => isFalse(attributes.get(name)))).size >
    1
  );
}

function isSet({ attributes }: XmlNode, name: string): boolean {
  return isTrue(attributes.get(name));
}
