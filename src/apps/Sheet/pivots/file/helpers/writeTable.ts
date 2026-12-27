import { MAIN_XMLNS } from '../../../file/helpers/emptyParts';
import { getRangeAddress } from '../../../file/helpers/ranges';
import {
  decodeText,
  encodeCharacters,
  findChild,
  getXml,
  serialize,
  type XmlNode,
} from '../../../file/helpers/xml';
import {
  type PivotField,
  type PivotLine,
  type TypedCaption,
} from '../../../types/PivotTable';
import { type KnownPivot } from '../../areas';
import {
  CAPTION_ATTRIBUTES,
  getTakenNames,
  getValueCaptions,
} from '../../captions';
import { getShape } from '../../createLines';
import { getShownKeys, sortKeys } from '../../helpers/items';
import { type OpenedSource } from '../../openSource';
import { moveFormats } from './moveFormats';
import { type FileField, VALUES_FIELD } from './readFields';

type Attributes = [string, number | string | undefined][];

/** Tells Excel to not show a row for the title of the values. */
const HIDDEN_VALUES_ROW =
  '<extLst><ext uri="{962EF5D1-5CA2-4c93-8EF4-DBF5C05439D2}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"><x14:pivotTableDefinition hideValuesRow="1"/></ext></extLst>';
const NEW_ATTRIBUTES: Attributes = [
  ['applyNumberFormats', 0],
  ['applyBorderFormats', 0],
  ['applyFontFormats', 0],
  ['applyPatternFormats', 0],
  ['applyAlignmentFormats', 0],
  ['applyWidthHeightFormats', 1],
  ['dataCaption', 'Values'],
  ['updatedVersion', 5],
  ['minRefreshableVersion', 3],
  ['useAutoFormatting', 1],
  ['itemPrintTitles', 1],
  ['createdVersion', 5],
  ['indent', 0],
  ['multipleFieldFilters', 0],
];
const NEW_STYLE_INFO =
  '<pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/>';

/** Keeps what the app does not know in the part that the table had. */
export function writeTable(
  pivot: KnownPivot,
  source: OpenedSource,
  cacheId: number,
  getFormatId: (format: string) => number,
  oldTable?: { fields: readonly FileField[]; root: XmlNode },
): string {
  const { definition, lines, name, range } = pivot;
  const {
    columns,
    dateGroups,
    filters,
    hasGrandColumn,
    hasGrandRow,
    layout,
    ownCaptions,
    rows,
    values,
  } = definition;
  const { headerCount, labelCount } = getShape(definition);
  const valueCaptions = getValueCaptions(definition);
  const isMultiple = values.length > 1;
  const usedFields = [...rows, ...columns, ...filters];
  /** The file lists the values of the groups even when they are not in the table. */
  const listedFields: PivotField[] = [
    ...usedFields,
    ...dateGroups
      .filter((group) => !usedFields.some((field) => field.name === group.name))
      .map((group) => ({ name: group.name })),
  ];
  /** Keys of the values of each field, in its order. */
  const fieldKeys = new Map(
    listedFields.map((field) => {
      const items = source.readColumn(field.name)?.items ?? new Map();

      return [field.name, sortKeys(items.keys(), items, field)];
    }),
  );
  const takenNames = new Set(
    [...getTakenNames(definition), ...valueCaptions].map((takenName) =>
      takenName.toLowerCase(),
    ),
  );
  const getIndex = (fieldName: string): number =>
    source.names.indexOf(fieldName);

  function writeAxis(
    elementName: 'col' | 'row',
    fields: readonly PivotField[],
    axisLines: readonly PivotLine[],
  ): string {
    const hasValues = elementName === 'col' && isMultiple;
    const indexes = [
      ...fields.map((field) => getIndex(field.name)),
      ...(hasValues ? [VALUES_FIELD] : []),
    ];
    let previousPath: number[] = [];

    const items = axisLines.map(({ kind, path, valueIndex = 0 }) => {
      const itemPath = [
        ...path.map((key, depth) =>
          Math.max(fieldKeys.get(fields[depth].name)?.indexOf(key) ?? 0, 0),
        ),
        ...(hasValues && kind === 'item' ? [valueIndex] : []),
      ];
      const difference = itemPath.findIndex(
        (index, depth) => index !== previousPath[depth],
      );
      const repeatedCount =
        difference === -1 ? Math.max(itemPath.length - 1, 0) : difference;
      const newIndexes = itemPath.slice(repeatedCount);
      previousPath = itemPath;

      return serialize(
        'i',
        [
          [
            't',
            kind === 'grand'
              ? 'grand'
              : kind === 'total'
                ? 'default'
                : undefined,
          ],
          ['r', repeatedCount || undefined],
          ['i', (hasValues && valueIndex) || undefined],
        ],
        (kind === 'grand' ? [0] : newIndexes)
          .map((index) => serialize('x', [['v', index || undefined]], ''))
          .join(''),
      );
    });

    return (
      writeList(
        `${elementName}Fields`,
        indexes.map((index) => serialize('field', [['x', index]], '')),
      ) + writeList(`${elementName}Items`, items)
    );
  }

  function writeField(fieldName: string): string {
    const isField = ({ name: otherName }: PivotField): boolean =>
      otherName === fieldName;
    const field = listedFields.find(isField);
    const axis = rows.some(isField)
      ? 'axisRow'
      : columns.some(isField)
        ? 'axisCol'
        : filters.some(isField)
          ? 'axisPage'
          : undefined;
    const node = oldTable?.fields.find(
      (oldField) => oldField.name === fieldName,
    )?.node;
    const oldCaption = decodeText(node?.attributes.get('name') ?? '');
    const { group, items } = (field && source.readColumn(fieldName)) ?? {};
    const shownKeys = field && items && getShownKeys(field, items);
    // One value alone is the current page of a filter
    const isPage = axis === 'axisPage' && shownKeys?.size === 1;
    const sharedKeys = [...(field && items ? items.keys() : [])];
    const itemList = (fieldKeys.get(fieldName) ?? []).map((key) =>
      serialize(
        'item',
        [
          ['h', !isPage && shownKeys && !shownKeys.has(key) ? 1 : undefined],
          ['x', sharedKeys.indexOf(key)],
        ],
        '',
      ),
    );

    if (field && !field.hasNoSubtotals) {
      itemList.push(serialize('item', [['t', 'default']], ''));
    }

    return serialize(
      'pivotField',
      new Map<string, number | string | undefined>([
        ...(node?.attributes ?? []),
        ['axis', axis],
        ['compact', layout === 'compact' ? undefined : 0],
        [
          'dataField',
          values.some((value) => value.name === fieldName) ? 1 : undefined,
        ],
        ...(field
          ? ([
              ['defaultSubtotal', field.hasNoSubtotals ? 0 : undefined],
              ['name', field.caption && encodeCharacters(field.caption)],
              [
                'sortType',
                field.isDescending && !field.order
                  ? 'descending'
                  : field.order || group
                    ? undefined
                    : 'ascending',
              ],
            ] satisfies Attributes)
          : takenNames.has(oldCaption.toLowerCase())
            ? ([['name', undefined]] satisfies Attributes)
            : []),
        [
          'multipleItemSelectionAllowed',
          axis === 'axisPage' && shownKeys && !isPage ? 1 : undefined,
        ],
        ['outline', layout === 'tabular' ? 0 : undefined],
        ['showAll', 0],
        ['subtotalTop', definition.areSubtotalsBelow ? 0 : undefined],
      ]),
      writeList('items', itemList) +
        (node?.children
          .filter((child) => child.name === 'extLst')
          .map(getXml)
          .join('') ?? ''),
    );
  }

  /** Of the only value that a filter keeps. */
  const getPageIndex = (field: PivotField): number | undefined => {
    const items = source.readColumn(field.name)?.items ?? new Map();
    const shownKeys = getShownKeys(field, items);

    return shownKeys?.size === 1
      ? fieldKeys.get(field.name)?.findIndex((key) => shownKeys.has(key))
      : undefined;
  };
  const dataFields = values.map(
    ({ calculation, format, name: valueName }, index) =>
      serialize(
        'dataField',
        [
          ['name', encodeCharacters(valueCaptions[index])],
          ['fld', getIndex(valueName)],
          ['subtotal', calculation === 'sum' ? undefined : calculation],
          ['baseField', 0],
          ['baseItem', 0],
          ['numFmtId', format === 'General' ? undefined : getFormatId(format)],
        ],
        '',
      ),
  );
  const formatPlaces: Parameters<typeof moveFormats>[1] = {
    getField: (index) => {
      const newIndex = getIndex(oldTable?.fields.at(index)?.name ?? '');

      return newIndex === -1 ? undefined : newIndex;
    },
    getItem: (fieldIndex, index) => {
      if (fieldIndex === VALUES_FIELD) {
        const { attributes } =
          findChild(oldTable?.root, 'dataFields')?.children.at(index) ?? {};
        const newIndex = values.findIndex(
          ({ calculation, name: valueName }) =>
            valueName ===
              oldTable?.fields.at(Number(attributes?.get('fld')))?.name &&
            calculation === (attributes?.get('subtotal') ?? 'sum'),
        );

        return newIndex === -1 ? undefined : newIndex;
      }
      const { items, name: fieldName = '' } =
        oldTable?.fields.at(fieldIndex) ?? {};
      const newIndex =
        fieldKeys.get(fieldName)?.indexOf(items?.at(index)?.key ?? '') ?? -1;

      return newIndex === -1 ? undefined : newIndex;
    },
  };
  const getOld = (elementName: string): string => {
    const node = findChild(oldTable?.root, elementName);

    return node ? getXml(node) : '';
  };

  return serialize(
    'pivotTableDefinition',
    new Map<string, number | string | undefined>([
      ['xmlns', MAIN_XMLNS],
      ...(oldTable?.root.attributes ?? NEW_ATTRIBUTES),
      ['cacheId', cacheId],
      ['colGrandTotals', hasGrandRow ? undefined : 0],
      ['compact', layout === 'compact' ? undefined : 0],
      ['compactData', layout === 'compact' ? undefined : 0],
      ['name', encodeCharacters(name)],
      ['outline', layout === 'tabular' ? undefined : 1],
      ['outlineData', layout === 'tabular' ? undefined : 1],
      ['rowGrandTotals', hasGrandColumn ? undefined : 0],
      ...Object.entries(CAPTION_ATTRIBUTES).map(
        ([key, attribute]): Attributes[number] => {
          const caption = ownCaptions?.[key as TypedCaption];

          return [attribute, caption && encodeCharacters(caption)];
        },
      ),
    ]),
    [
      serialize(
        'location',
        [
          ['ref', getRangeAddress(range)],
          ['firstHeaderRow', isMultiple && headerCount === 1 ? 0 : 1],
          ['firstDataRow', headerCount],
          ['firstDataCol', labelCount],
          ['rowPageCount', filters.length || undefined],
          ['colPageCount', filters.length > 0 ? 1 : undefined],
        ],
        '',
      ),
      writeList('pivotFields', source.names.map(writeField)),
      writeAxis('row', rows, lines.rows.slice(headerCount)),
      writeAxis('col', columns, lines.columns.slice(labelCount)),
      writeList(
        'pageFields',
        filters.map((field) =>
          serialize(
            'pageField',
            [
              ['fld', getIndex(field.name)],
              ['item', getPageIndex(field)],
              ['hier', -1],
            ],
            '',
          ),
        ),
      ),
      writeList('dataFields', dataFields),
      moveFormats(findChild(oldTable?.root, 'formats'), formatPlaces),
      moveFormats(findChild(oldTable?.root, 'chartFormats'), formatPlaces),
      oldTable ? getOld('pivotTableStyleInfo') : NEW_STYLE_INFO,
      oldTable ? getOld('extLst') : HIDDEN_VALUES_ROW,
    ].join(''),
  );
}

/** Nothing for an empty list, which the format refuses. */
function writeList(name: string, items: readonly string[]): string {
  return items.length > 0
    ? serialize(name, [['count', items.length]], items.join(''))
    : '';
}
