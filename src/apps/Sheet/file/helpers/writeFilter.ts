import { type FilterColumn, type FilterCriterion } from '../../types/Filter';
import { type SheetFilter } from '../../types/Workbook';
import { getRangeAddress } from './ranges';
import { DATE_PARTS, readFilterColumn } from './readFilterColumns';
import {
  encodeCharacters,
  findChild,
  getXml,
  serialize,
  type XmlNode,
} from './xml';

/** Filter of a sheet or a table, where the criteria that did not change stay as they were written. */
export function writeFilter(
  parent: XmlNode,
  filter: SheetFilter | undefined,
): string {
  if (!filter) {
    return '';
  }
  const { prefix } = parent;
  const node = findChild(parent, 'autoFilter');
  const columns = [...filter.columns]
    .sort(([index], [otherIndex]) => index - otherIndex)
    .map(([index, column]) => {
      const oldNode = node?.children.find(
        ({ attributes, name }) =>
          name === 'filterColumn' && Number(attributes.get('colId')) === index,
      );

      return oldNode && isSame(readFilterColumn(oldNode), column)
        ? getXml(oldNode)
        : serialize(
            `${prefix}filterColumn`,
            [
              ['colId', index],
              ['hiddenButton', column.hasNoButton ? 1 : undefined],
            ],
            column.criterion ? writeCriterion(prefix, column.criterion) : '',
          );
    });
  const others = (node?.children ?? [])
    .filter(({ name }) => name !== 'filterColumn')
    .map(getXml);

  return serialize(
    `${prefix}autoFilter`,
    new Map([
      ...(node?.attributes ?? []),
      ['ref', getRangeAddress(filter.range)] as const,
    ]),
    [...columns, ...others].join(''),
  );
}

function isSame(column: FilterColumn, other: FilterColumn): boolean {
  return JSON.stringify(column) === JSON.stringify(other);
}

function writeCriterion(prefix: string, criterion: FilterCriterion): string {
  if (criterion.type === 'unknown') {
    return '';
  }
  if (criterion.type === 'comparisons') {
    return serialize(
      `${prefix}customFilters`,
      [['and', criterion.needsAll ? 1 : undefined]],
      criterion.comparisons
        .map(({ operator, value }) =>
          serialize(
            `${prefix}customFilter`,
            [
              ['operator', operator === 'equal' ? undefined : operator],
              ['val', encodeCharacters(value)],
            ],
            '',
          ),
        )
        .join(''),
    );
  }
  const { dates, hasBlanks, texts } = criterion;

  return serialize(
    `${prefix}filters`,
    [['blank', hasBlanks ? 1 : undefined]],
    [
      ...texts.map((text) =>
        serialize(`${prefix}filter`, [['val', encodeCharacters(text)]], ''),
      ),
      ...dates.map((date) =>
        serialize(
          `${prefix}dateGroupItem`,
          [
            ...DATE_PARTS.map((part) => [part, date[part]] as const),
            [
              'dateTimeGrouping',
              DATE_PARTS.findLast((part) => date[part] !== undefined),
            ],
          ],
          '',
        ),
      ),
    ].join(''),
  );
}
