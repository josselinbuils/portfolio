import { findChild, type XmlNode } from '../../../file/helpers/xml';
import {
  type PivotDefinition,
  type PivotLine,
} from '../../../types/PivotTable';
import { type FileField, getFieldIndexes, VALUES_FIELD } from './readFields';

type Line = Omit<PivotLine, 'family'>;

/** Rows or columns of a pivot table, without its headers and its labels. */
export function readLines(
  table: XmlNode,
  axis: 'col' | 'row',
  fields: readonly FileField[],
  { values }: PivotDefinition,
): Line[] {
  const indexes = getFieldIndexes(table, `${axis}Fields`).filter(
    (index) => index !== VALUES_FIELD,
  );
  let path: string[] = [];

  return (findChild(table, `${axis}Items`)?.children ?? []).map(
    ({ attributes, children }) => {
      const type = attributes.get('t') ?? 'data';
      const repeatedCount = Number(attributes.get('r') ?? 0);
      const pathLength = Math.min(
        repeatedCount + children.length,
        indexes.length,
      );

      path = Array.from({ length: pathLength }, (_, depth) =>
        depth < repeatedCount
          ? path[depth]
          : (fields[indexes[depth]].items.at(
              Number(children[depth - repeatedCount].attributes.get('v') ?? 0),
            )?.key ?? ''),
      );
      return {
        kind: getKind(type, pathLength === indexes.length),
        path: type === 'grand' ? [] : path,
        ...(axis === 'col' &&
          values.length > 0 && {
            valueIndex: Number(attributes.get('i') ?? 0),
          }),
      };
    },
  );
}

function getKind(type: string, isWhole: boolean): PivotLine['kind'] {
  if (type === 'data') {
    return isWhole ? 'item' : 'group';
  }
  return type === 'grand' ? 'grand' : 'total';
}
