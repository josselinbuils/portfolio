import { parseIsoDate } from '../../../file/helpers/dates';
import {
  decodeText,
  findChild,
  isTrue,
  type XmlNode,
} from '../../../file/helpers/xml';
import { type DateGroup, type DateUnit } from '../../../types/PivotTable';
import { type CellValue } from '../../../types/Workbook';
import { DATE_UNITS, listGroupNumbers } from '../../dateGroups';
import { getItemKey, roundDate } from '../../helpers/items';

/** Column of the source of a pivot table, as its file describes it. */
export type FileField = {
  /** Undefined unless it gathers dates as the app does. */
  group?: DateGroup;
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

/** For an attribute that is true by default. */
export function isFalse(value: string | undefined): boolean {
  return value === '0' || value === 'false';
}

/** The file keeps the values of the source in a cache, that several tables can share. */
export function readFields(
  table: XmlNode,
  cache: XmlNode,
  usesDates1904: boolean,
): FileField[] {
  const nodes = findChild(table, 'pivotFields')?.children ?? [];
  const cacheFields = findChild(cache, 'cacheFields')?.children ?? [];

  return cacheFields.flatMap((cacheField, index) => {
    const node = nodes.at(index);
    const { group, numbers } = readGroup(cacheField, cacheFields) ?? {};
    const values =
      numbers ??
      (findChild(cacheField, 'sharedItems')?.children ?? []).map((item) =>
        readValue(item, usesDates1904),
      );

    return node
      ? [
          {
            ...(group && { group }),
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
            name: readName(cacheField),
            node,
          },
        ]
      : [];
  });
}

function isDateUnit(name: string): name is DateUnit {
  return Object.hasOwn(DATE_UNITS, name);
}

/** Whether it goes from the first date to the last one, by one unit. */
function isWholeRange(range: XmlNode['attributes']): boolean {
  return (
    !isFalse(range.get('autoStart')) &&
    !isFalse(range.get('autoEnd')) &&
    Number(range.get('groupInterval') ?? 1) === 1
  );
}

/** With the number of each of its items. */
function readGroup(
  cacheField: XmlNode,
  cacheFields: readonly XmlNode[],
): { group: DateGroup; numbers: number[] } | undefined {
  const node = findChild(cacheField, 'fieldGroup');
  const range = findChild(node, 'rangePr')?.attributes;
  const dates = cacheFields.at(
    Number(node?.attributes.get('base') ?? Infinity),
  );
  const unit = range?.get('groupBy') ?? '';

  if (
    !range ||
    !dates ||
    isFalse(dates.attributes.get('databaseField')) ||
    !isDateUnit(unit) ||
    !isWholeRange(range)
  ) {
    return undefined;
  }
  const texts = (findChild(node, 'groupItems')?.children ?? []).map(
    ({ attributes }) => decodeText(attributes.get('v') ?? ''),
  );
  const isYear = unit === 'years';

  return {
    group: {
      column: readName(dates),
      ...(!isYear && { labels: texts.slice(1, -1) }),
      name: readName(cacheField),
      unit,
    },
    numbers: listGroupNumbers(
      isYear ? Number.parseInt(range.get('startDate') ?? '', 10) : 1,
      texts.length,
    ),
  };
}

function readName({ attributes }: XmlNode): string {
  return decodeText(attributes.get('name') ?? '');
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
