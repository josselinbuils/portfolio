import { parseRanges } from '../../../file/helpers/ranges';
import {
  decodeText,
  findAll,
  findChild,
  isTrue,
  type XmlNode,
} from '../../../file/helpers/xml';
import {
  type PivotCalculation,
  type PivotDefinition,
  type PivotField,
  type PivotSource,
} from '../../../types/PivotTable';
import { type Workbook } from '../../../types/Workbook';
import { CAPTIONS, getUsualCaption } from '../../captions';
import { isAddedGroup } from '../../dateGroups';
import { type PivotItems, sortKeys } from '../../helpers/items';
import { findSource } from '../../openSource';
import {
  type FileField,
  getFieldIndexes,
  isFalse,
  VALUES_FIELD,
} from './readFields';

/** Undefined if its source is not in the file. Its captions are the default ones. */
export function readDefinition(
  table: XmlNode,
  cache: XmlNode,
  fields: readonly FileField[],
  workbook: Workbook,
  formats: ReadonlyMap<number, string>,
): PivotDefinition | undefined {
  const { attributes } = table;
  const source = readSource(cache, workbook);

  if (!source || !findSource(workbook, source)) {
    return undefined;
  }
  const dateGroups = fields.flatMap(({ group }) => group ?? []);
  const readAxis = (name: string): PivotField[] =>
    getFieldIndexes(table, name)
      .filter((index) => index !== VALUES_FIELD)
      .map((index) => readField(fields[index]));
  const rows = readAxis('rowFields');
  const [firstRow, firstColumn] = ['rowFields', 'colFields'].map((name) =>
    getFieldIndexes(table, name)
      .filter((index) => index !== VALUES_FIELD)
      .map((index) => fields[index].node.attributes)
      .at(0),
  );
  const firstField = firstRow ?? firstColumn;
  const missingCaption = attributes.get('missingCaption');
  const values = (findChild(table, 'dataFields')?.children ?? []).map(
    ({ attributes: valueAttributes }) => {
      const calculation = (valueAttributes.get('subtotal') ??
        'sum') as PivotCalculation;
      const name = fields[Number(valueAttributes.get('fld'))].name;
      const caption = decodeText(valueAttributes.get('name') ?? '');
      const value = {
        calculation,
        format:
          formats.get(Number(valueAttributes.get('numFmtId'))) ?? 'General',
        name,
      };

      return caption === '' || caption === getUsualCaption(value)
        ? value
        : { ...value, caption };
    },
  );

  return {
    areSubtotalsBelow: isFalse(firstRow?.get('subtotalTop')),
    captions: CAPTIONS,
    columnNames: fields
      .filter(({ group }) => !group || !isAddedGroup(group))
      .map(({ name }) => name),
    columns: readAxis('colFields'),
    dateGroups,
    ...(missingCaption && { emptyValue: decodeText(missingCaption) }),
    filters: (findChild(table, 'pageFields')?.children ?? []).map(
      ({ attributes: filterAttributes }) => {
        const field = fields[Number(filterAttributes.get('fld'))];
        const item = field.items.at(
          Number(filterAttributes.get('item') ?? Infinity),
        );

        return {
          ...readField(field),
          ...(item && { shown: [item.key] }),
        };
      },
    ),
    hasGrandColumn: !isFalse(attributes.get('rowGrandTotals')),
    hasGrandRow: !isFalse(attributes.get('colGrandTotals')),
    hasValuesRow: !findAll(table, 'pivotTableDefinition').some((node) =>
      isTrue(node.attributes.get('hideValuesRow')),
    ),
    layout: isFalse(firstField?.get('outline'))
      ? 'tabular'
      : isFalse(firstField?.get('compact'))
        ? 'outline'
        : 'compact',
    rows,
    source,
    values,
  };
}

function readField({ items, name, node }: FileField): PivotField {
  const caption = node.attributes.get('name');
  const sort = node.attributes.get('sortType');
  const keptItems = items.filter((item) => item !== undefined);
  const keys = keptItems.map(({ key }) => key);
  const values: PivotItems = new Map(
    keptItems.map(({ key, value }) => [key, value]),
  );
  const hasOwnOrder =
    sort === undefined || sort === 'manual'
      ? sortKeys(keys, values, {}).some((key, index) => key !== keys[index])
      : false;

  return {
    ...(caption && { caption: decodeText(caption) }),
    ...(isFalse(node.attributes.get('defaultSubtotal')) && {
      hasNoSubtotals: true,
    }),
    ...(sort === 'descending' && { isDescending: true }),
    name,
    ...(hasOwnOrder && { order: keys }),
    ...(keptItems.some(({ isHidden }) => isHidden) && {
      shown: keptItems
        .filter(({ isHidden }) => !isHidden)
        .map(({ key }) => key),
    }),
  };
}

function readSource(
  cache: XmlNode,
  { sheets }: Workbook,
): PivotSource | undefined {
  const attributes = findChild(
    findChild(cache, 'cacheSource'),
    'worksheetSource',
  )?.attributes;
  const name = attributes?.get('name');
  const sheet = sheets.find(
    (item) =>
      item.name.toLowerCase() === attributes?.get('sheet')?.toLowerCase(),
  );
  const [range] = parseRanges(attributes?.get('ref'));

  return name
    ? { name: decodeText(name) }
    : sheet && parseRanges(attributes?.get('ref')).length > 0
      ? { range, sheetId: sheet.id }
      : undefined;
}
