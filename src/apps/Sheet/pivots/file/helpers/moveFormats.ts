import {
  editXml,
  findAll,
  getXml,
  serialize,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from '../../../file/helpers/xml';
import { VALUES_FIELD } from './readFields';

/** Where the fields and their items are after a change, undefined for the ones that are gone. */
type Places = {
  getField: (index: number) => number | undefined;
  /** Of the values, for their own field. */
  getItem: (field: number, index: number) => number | undefined;
};

/** Same as the one of the values, for the files that have no negative number there. */
const UNSIGNED_VALUES_FIELD = 2 ** 32 - 2;

/** The styles that Excel gives to parts of a pivot table, or of its charts, which it knows by their fields. */
export function moveFormats(
  list: undefined | XmlNode,
  { getField, getItem }: Places,
): string {
  const getNewField = (field: number): number | undefined =>
    field === VALUES_FIELD || field === UNSIGNED_VALUES_FIELD
      ? field
      : getField(field);

  function moveFormat(format: XmlNode): string[] {
    const edits: XmlEdit[] = [];

    for (const node of [
      ...findAll(format, 'pivotArea'),
      ...findAll(format, 'reference'),
    ]) {
      const field = Number(node.attributes.get('field'));

      if (!node.attributes.has('field')) {
        continue;
      }
      const newField = getNewField(field);
      const items = node.children.filter(({ name }) => name === 'x');
      const newItems = items.flatMap(({ attributes }) => {
        const index = getItem(
          field === UNSIGNED_VALUES_FIELD ? VALUES_FIELD : field,
          Number(attributes.get('v')),
        );

        return index === undefined ? [] : [index];
      });

      if (
        newField === undefined ||
        (items.length > 0 && newItems.length === 0)
      ) {
        return [];
      }
      edits.push(
        updateTag(node, [
          ['field', newField],
          ...(items.length > 0 ? [['count', newItems.length] as const] : []),
        ]),
      );
      if (items.length > 0) {
        edits.push({
          end: items[items.length - 1].end,
          start: items[0].start,
          text: newItems
            .map((index) => serialize(`${node.prefix}x`, [['v', index]], ''))
            .join(''),
        });
      }
    }
    const { start } = format;

    return [
      editXml(
        getXml(format),
        edits.map((edit) => ({
          ...edit,
          end: edit.end - start,
          start: edit.start - start,
        })),
      ),
    ];
  }

  const formats = list?.children.flatMap(moveFormat) ?? [];

  return list && formats.length > 0
    ? serialize(
        list.prefix + list.name,
        [['count', formats.length]],
        formats.join(''),
      )
    : '';
}
