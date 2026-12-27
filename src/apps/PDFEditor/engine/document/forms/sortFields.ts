import { type FormField } from '../../../types/FormField';
import { type Box } from '../../../types/Geometry';

export type OrderedField = {
  field: FormField;
  /** Its place at each level of the structure of the document. Empty when it is not in it. */
  structurePosition: number[];
};

/**
 * Puts the fields of a page, given in the order of the file, in the one of the
 * tab key: `order` is what the page asks for, by rows, columns or structure.
 */
export function sortFields(items: OrderedField[], order: string): FormField[] {
  const fields = items.map(({ field }) => field);

  switch (order) {
    case 'C':
      return sortByRows(fields, ({ height, width, x, y }) => ({
        height: width,
        width: height,
        x: y,
        y: x,
      }));
    case 'R':
      return sortByRows(fields, (box) => box);
    case 'S':
      return items
        .toSorted(
          ({ structurePosition: a }, { structurePosition: b }) =>
            Number(a.length === 0) - Number(b.length === 0) ||
            comparePositions(a, b),
        )
        .map(({ field }) => field);
    default:
      return fields;
  }
}

function comparePositions(a: number[], b: number[]): number {
  const level = a.findIndex((position, index) => position !== b[index]);

  return level < 0 ? a.length - b.length : a[level] - (b[level] ?? -1);
}

/** Two fields are in the same row when the middle of one is beside the first one of the row. */
function sortByRows(
  fields: FormField[],
  getBox: (box: Box) => Box,
): FormField[] {
  const rows: FormField[][] = [];
  let bottom = -Infinity;

  for (const field of fields.toSorted(
    (a, b) => getBox(a.box).y - getBox(b.box).y,
  )) {
    const { height, y } = getBox(field.box);

    if (y + height / 2 > bottom) {
      rows.push([]);
      bottom = y + height;
    }
    rows.at(-1)?.push(field);
  }
  return rows.flatMap((row) =>
    row.toSorted((a, b) => getBox(a.box).x - getBox(b.box).x),
  );
}
