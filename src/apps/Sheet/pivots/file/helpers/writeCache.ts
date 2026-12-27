import { MAIN_XMLNS } from '../../../file/helpers/emptyParts';
import { getRangeAddress } from '../../../file/helpers/ranges';
import { encodeCharacters, serialize } from '../../../file/helpers/xml';
import { getDate } from '../../../formats/helpers/dateSerial';
import { getSheet } from '../../../store/utils/cells';
import { type PivotDefinition } from '../../../types/PivotTable';
import { type CellValue, type Workbook } from '../../../types/Workbook';
import { type OpenedSource, type SourceColumn } from '../../openSource';

type Attributes = [string, number | string | undefined][];

/** Before the first of March 1900, a day that never existed moves the dates. */
const FIRST_SAFE_DATE = 61;
const DAY_SECONDS = 86_400;
const LONG_TEXT_LENGTH = 255;

/** Source of a pivot table, with the values of its groups. The app that opens the file reads the rest there. */
export function writeCache(
  { columns, filters, rows, source: pivotSource }: PivotDefinition,
  source: OpenedSource,
  workbook: Workbook,
  getFormatId: (format: string) => number,
): string {
  const { usesDates1904 } = workbook;
  const groupNames = [...columns, ...filters, ...rows].map(({ name }) => name);
  const fields = source.names.map((name) => {
    const column = groupNames.includes(name)
      ? source.readColumn(name)
      : undefined;

    return serialize(
      'cacheField',
      [
        ['name', encodeCharacters(name)],
        ['numFmtId', column ? getFormatId(column.format) : 0],
      ],
      column
        ? writeItems(column, usesDates1904)
        : serialize('sharedItems', [], ''),
    );
  });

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
  const min = numbers.reduce(
    (first, second) => Math.min(first, second),
    Infinity,
  );
  const max = numbers.reduce(
    (first, second) => Math.max(first, second),
    -Infinity,
  );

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
            ['minDate', getIsoDate(min, usesDates1904)],
            // Excel takes the next day when there is no time
            [
              'maxDate',
              getIsoDate(
                max + (numbers.every(Number.isInteger) ? 1 : 0),
                usesDates1904,
              ),
            ],
          ] satisfies Attributes)
        : ([
            ['containsNumber', 1],
            [
              'containsInteger',
              numbers.every(Number.isInteger) ? 1 : undefined,
            ],
            ['minValue', min],
            ['maxValue', max],
          ] satisfies Attributes)
      : []),
    ['count', values.length],
    [
      'longText',
      texts.some((text) => text.length > LONG_TEXT_LENGTH) ? 1 : undefined,
    ],
  ];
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
