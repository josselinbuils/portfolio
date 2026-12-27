import {
  type DateGroup,
  type FilterColumn,
  type FilterColumns,
  type FilterCriterion,
  type FilterOperator,
} from '../../types/Filter';
import { decodeText, isTrue, type XmlNode } from './xml';

export const DATE_PARTS = [
  'year',
  'month',
  'day',
  'hour',
  'minute',
  'second',
] as const;

export function readFilterColumn({
  attributes,
  children,
}: XmlNode): FilterColumn {
  const criterion = children.find(({ name }) => name !== 'extLst');
  const hasNoButton =
    isTrue(attributes.get('hiddenButton')) ||
    !isTrue(attributes.get('showButton') ?? '1');

  return {
    ...(criterion && { criterion: readCriterion(criterion) }),
    ...(hasNoButton && { hasNoButton }),
  };
}

export function readFilterColumns(filter: XmlNode): FilterColumns {
  return new Map(
    filter.children
      .filter(({ name }) => name === 'filterColumn')
      .map((node) => [
        Number(node.attributes.get('colId')),
        readFilterColumn(node),
      ]),
  );
}

function readCriterion({
  attributes,
  children,
  name,
}: XmlNode): FilterCriterion {
  if (name === 'customFilters') {
    return {
      comparisons: children.map(({ attributes: comparison }) => ({
        operator: (comparison.get('operator') ?? 'equal') as FilterOperator,
        value: decodeText(comparison.get('val') ?? ''),
      })),
      needsAll: isTrue(attributes.get('and')),
      type: 'comparisons',
    };
  }
  if (name !== 'filters') {
    return { type: 'unknown' };
  }
  return {
    dates: children
      .filter((child) => child.name === 'dateGroupItem')
      .map(readDateGroup),
    hasBlanks: isTrue(attributes.get('blank')),
    texts: children
      .filter((child) => child.name === 'filter')
      .map((child) => decodeText(child.attributes.get('val') ?? '')),
    type: 'values',
  };
}

function readDateGroup({ attributes }: XmlNode): DateGroup {
  const last = DATE_PARTS.findIndex(
    (part) => part === attributes.get('dateTimeGrouping'),
  );

  return Object.fromEntries(
    DATE_PARTS.slice(0, last + 1).map((part) => [
      part,
      Number(attributes.get(part)),
    ]),
  ) as DateGroup;
}
