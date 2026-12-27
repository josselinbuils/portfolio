import { parseIsoDate } from '../../../file/helpers/dates';
import {
  decodeText,
  findChild,
  isTrue,
  type XmlNode,
} from '../../../file/helpers/xml';
import { type CellValue } from '../../../types/Workbook';
import { getItemKey, roundDate } from '../../helpers/items';

/** Column of the source of a pivot table, as its file describes it. */
export type FileField = {
  /** In the order of the table, with nothing for the totals. */
  items: readonly (FileItem | undefined)[];
  name: string;
  /** In the table, unlike the one of the cache. */
  node: XmlNode;
};

export type FileItem = {
  isHidden: boolean;
  /** Whether the source no longer has it. */
  isMissing: boolean;
  key: string;
  value: CellValue | undefined;
};

/** Index that stands for the values among the fields of a pivot table. */
export const VALUES_FIELD = -2;

/** Of the rows, the columns, the filters or the values of a pivot table. */
export function getFieldIndexes(table: XmlNode, name: string): number[] {
  return (findChild(table, name)?.children ?? []).map(({ attributes }) =>
    Number(attributes.get('x') ?? attributes.get('fld')),
  );
}

/** The file keeps the values of the source in a cache, that several tables can share. */
export function readFields(
  table: XmlNode,
  cache: XmlNode,
  usesDates1904: boolean,
): FileField[] {
  const nodes = findChild(table, 'pivotFields')?.children ?? [];

  return (findChild(cache, 'cacheFields')?.children ?? []).flatMap(
    (cacheField, index) => {
      const node = nodes.at(index);
      const values = (findChild(cacheField, 'sharedItems')?.children ?? []).map(
        (item) => readValue(item, usesDates1904),
      );

      return node
        ? [
            {
              items: (findChild(node, 'items')?.children ?? []).map(
                ({ attributes }) => {
                  const value = values[Number(attributes.get('x'))];

                  return (attributes.get('t') ?? 'data') === 'data'
                    ? {
                        isHidden: isTrue(attributes.get('h')),
                        isMissing: isTrue(attributes.get('m')),
                        key: getItemKey(value),
                        value,
                      }
                    : undefined;
                },
              ),
              name: decodeText(cacheField.attributes.get('name') ?? ''),
              node,
            },
          ]
        : [];
    },
  );
}

function readValue(
  { attributes, name }: XmlNode,
  usesDates1904: boolean,
): CellValue | undefined {
  const text = attributes.get('v') ?? '';

  switch (name) {
    case 'b':
      return isTrue(text);
    case 'd':
      return roundDate(parseIsoDate(text, usesDates1904) ?? 0);
    case 'e':
      return { error: text };
    case 'n':
      return Number(text);
    case 's':
      return decodeText(text);
    default:
      return undefined;
  }
}
