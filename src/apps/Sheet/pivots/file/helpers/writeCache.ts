import { MAIN_XMLNS } from '../../../file/helpers/emptyParts';
import { getRangeAddress } from '../../../file/helpers/ranges';
import { encodeCharacters, serialize } from '../../../file/helpers/xml';
import { getDate } from '../../../formats/helpers/dateSerial';
import { getSheet } from '../../../store/utils/cells';
import { type PivotDefinition } from '../../../types/PivotTable';
import { type CellValue, type Workbook } from '../../../types/Workbook';
import { getSpan } from '../../dateGroups';
import { FIRST_SAFE_DATE } from '../../helpers/items';
import { type OpenedSource, type SourceColumn } from '../../openSource';

type Attributes = [string, number | string | undefined][];

const DAY_SECONDS = 86_400;
const LONG_TEXT_LENGTH = 255;

/** Source of a pivot table, with the values of its groups. The app that opens the file reads the rest there. */
export function writeCache(
  { columns, dateGroups, filters, rows, source: pivotSource }: PivotDefinition,
  source: OpenedSource,
  workbook: Workbook,
  getFormatId: (format: string) => number,
): string {
  const { usesDates1904 } = workbook;
  const usedNames = new Set([
    ...[...columns, ...filters, ...rows].map(({ name }) => name),
    ...dateGroups.flatMap(({ column, name }) => [column, name]),
  ]);
  const fields = source.names.map((name) => {
    const column = usedNames.has(name) ? source.readColumn(name) : undefined;
    const isAdded = !!column?.group && column.group.dates.name !== name;

    return serialize(
      'cacheField',
      [
        ['name', encodeCharacters(name)],
        ['numFmtId', column && !isAdded ? getFormatId(column.format) : 0],
        ['databaseField', isAdded ? 0 : undefined],
      ],
      (isAdded
        ? ''
        : column
          ? writeItems(column.group?.dates ?? column, usesDates1904)
          : serialize('sharedItems', [], '')) + writeGroup(name, column),
    );
  });

  /** The dates know their largest unit, and each unit knows its dates. */
  function writeGroup(name: string, column?: SourceColumn): string {
    const { group } = column ?? {};
    const parent = source.names.findLastIndex(
      (other) =>
        other !== name &&
        dateGroups.some((item) => item.name === other && item.column === name),
    );

    return group || parent !== -1
      ? serialize(
          'fieldGroup',
          [
            ['par', parent === -1 ? undefined : parent],
            ['base', group && source.names.indexOf(group.dates.name)],
          ],
          group ? writeGroupItems(group, usesDates1904) : '',
        )
      : '';
  }

  return serialize(
    'pivotCacheDefinition',
    [
      ['xmlns', MAIN_XMLNS],
      ['saveData', 0],
      ['refreshOnLoad', 1],
      ['createdVersion', 5],
      ['refreshedVersion', 5],
      ['minRefreshableVersion', 3],
    ],
    serialize(
      'cacheSource',
      [['type', 'worksheet']],
      serialize(
        'worksheetSource',
        'name' in pivotSource
          ? [['name', encodeCharacters(pivotSource.name)]]
          : [
              ['ref', getRangeAddress(pivotSource.range)],
              ['sheet', getSheet(workbook, pivotSource.sheetId).name],
            ],
        '',
      ),
    ) + serialize('cacheFields', [['count', fields.length]], fields.join('')),
  );
}

/** Such as 2024-12-26T10:30:00. */
function getIsoDate(date: number, usesDates1904: boolean): string {
  const { day, month, year } = getDate(date, usesDates1904);
  const seconds = Math.round((date % 1) * DAY_SECONDS);
  const time = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  const pad = (number: number): string => String(number).padStart(2, '0');

  return `${[String(year).padStart(4, '0'), pad(month), pad(day)].join('-')}T${time.map(pad).join(':')}`;
}

/** The attributes tell the types of the values, as Excel wants. */
function getTypes(
  values: readonly (CellValue | undefined)[],
  isDate: boolean,
  usesDates1904: boolean,
): Attributes {
  const numbers = values.filter((value) => typeof value === 'number');
  const texts = values.filter((value) => typeof value === 'string');
  const others = values.filter(
    (value) => typeof value === 'boolean' || typeof value === 'object',
  );
  const hasBlank = values.includes(undefined);
  const hasText = texts.length + others.length > 0;
  const hasNumber = numbers.length > 0;
  const { end, last, start } = getSpan(numbers);

  return [
    [
      'containsSemiMixedTypes',
      hasNumber && !hasText && !hasBlank ? 0 : undefined,
    ],
    ['containsNonDate', hasNumber && isDate && !hasText ? 0 : undefined],
    ['containsDate', hasNumber && isDate ? 1 : undefined],
    ['containsString', hasNumber && !hasText ? 0 : undefined],
    ['containsBlank', hasBlank ? 1 : undefined],
    ['containsMixedTypes', hasNumber && hasText ? 1 : undefined],
    ...(hasNumber
      ? isDate
        ? ([
            ['minDate', getIsoDate(start, usesDates1904)],
            ['maxDate', getIsoDate(end, usesDates1904)],
          ] satisfies Attributes)
        : ([
            ['containsNumber', 1],
            [
              'containsInteger',
              numbers.every(Number.isInteger) ? 1 : undefined,
            ],
            ['minValue', start],
            ['maxValue', last],
          ] satisfies Attributes)
      : []),
    ['count', values.length],
    [
      'longText',
      texts.some((text) => text.length > LONG_TEXT_LENGTH) ? 1 : undefined,
    ],
  ];
}

function writeGroupItems(
  { end, labels, start, unit }: NonNullable<SourceColumn['group']>,
  usesDates1904: boolean,
): string {
  return (
    serialize(
      'rangePr',
      [
        ['groupBy', unit],
        ['startDate', getIsoDate(start, usesDates1904)],
        ['endDate', getIsoDate(end, usesDates1904)],
      ],
      '',
    ) +
    serialize(
      'groupItems',
      [['count', labels.size]],
      [...labels.values()]
        .map((label) => serialize('s', [['v', encodeCharacters(label)]], ''))
        .join(''),
    )
  );
}

function writeItems(
  { isDate: hasDates, items }: SourceColumn,
  usesDates1904: boolean,
): string {
  const values = [...items.values()];
  const isDate =
    hasDates &&
    values.every(
      (value) => typeof value !== 'number' || value >= FIRST_SAFE_DATE,
    );

  return serialize(
    'sharedItems',
    getTypes(values, isDate, usesDates1904),
    values
      .map((value) => {
        switch (typeof value) {
          case 'boolean':
            return serialize('b', [['v', Number(value)]], '');
          case 'number':
            return isDate
              ? serialize('d', [['v', getIsoDate(value, usesDates1904)]], '')
              : serialize('n', [['v', value]], '');
          case 'object':
            return serialize('e', [['v', value.error]], '');
          case 'string':
            return serialize('s', [['v', encodeCharacters(value)]], '');
          default:
            return serialize('m', [], '');
        }
      })
      .join(''),
  );
}
