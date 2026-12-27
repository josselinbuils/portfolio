import { type Position } from '../../types/Workbook';

/** Frames of the notes, in the old format of the drawings that is not always valid XML. */
const SHAPE =
  /<((?:\w+:)?)shape\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1shape>/g;
/** What the frames of the notes refer to. */
const SHAPE_TYPE_ID = '_x0000_t202';
const SHAPE_TYPE = `<v:shapetype id="${SHAPE_TYPE_ID}" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>`;

export const EMPTY_NOTES_DRAWING = `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout>${SHAPE_TYPE}</xml>`;

/** Frame of a note of A1, hidden until the pointer is over the cell. */
export const NOTE_SHAPE = `<v:shape id="_x0000_s1025" type="#${SHAPE_TYPE_ID}" style="position:absolute;width:108pt;height:59.25pt;z-index:1;visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:shadow color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>1, 15, 0, 2, 3, 15, 4, 1</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>0</x:Row><x:Column>0</x:Column></x:ClientData></v:shape>`;

/** Adds frames to a drawing, each one with an id that no other has. */
export function addNoteShapes(
  source: string,
  shapes: readonly string[],
): string {
  const ids = new Set(
    Array.from(source.matchAll(/_x0000_s(\d+)/g), ([, id]) => Number(id)),
  );
  let lastId = Math.max(1024, ...ids);

  const content = shapes
    .map((shape) => {
      const id = Number(/_x0000_s(\d+)/.exec(shape)?.[1]);
      const newId = id > 0 && !ids.has(id) ? id : ++lastId;

      ids.add(newId);
      lastId = Math.max(lastId, newId);

      return shape
        .replace(/(\sid=)("[^"]*"|'[^']*')/, `$1"_x0000_s${newId}"`)
        .replace(/(\so:spid=)("[^"]*"|'[^']*')/, `$1"_x0000_s${newId}"`);
    })
    .join('');
  const hasType = source.includes(SHAPE_TYPE_ID);

  return source.replace(
    /(?=<\/(?:\w+:)?xml>\s*$)/,
    () => (hasType ? '' : SHAPE_TYPE) + content,
  );
}

/** Replaces the frames of the notes of a drawing, or removes the ones that become empty. */
export function mapNoteShapes(
  source: string,
  replace: (shape: string, position: Position) => string,
): string {
  return source.replace(SHAPE, (shape) => {
    const position = getPosition(shape);

    return position ? replace(shape, position) : shape;
  });
}

/** Moves the frame of a note with its cell. */
export function moveNoteShape(
  shape: string,
  { column, row }: Position,
): string {
  const from = getPosition(shape) ?? { column, row };

  return shape
    .replace(/(:Row>)[^<]*/, `$1${row}`)
    .replace(/(:Column>)[^<]*/, `$1${column}`)
    .replace(/(:Anchor>)([^<]*)/, (_, tag: string, text: string) => {
      // Column, distance, row and distance of a corner, then of the other one
      const values = text.split(',').map(Number);
      const [left, , top] = values;
      const distances = [
        Math.max(column - from.column, -left),
        0,
        Math.max(row - from.row, -top),
        0,
      ];

      return (
        tag +
        values
          .map((value, index) => value + distances[index % distances.length])
          .join(', ')
      );
    });
}

/** Cell of the note of a frame, if it is one. */
function getPosition(shape: string): Position | undefined {
  const [column, row] = ['Column', 'Row'].map((name) =>
    Number(new RegExp(`:${name}>\\s*(\\d+)\\s*<`).exec(shape)?.[1]),
  );

  return Number.isNaN(column) || Number.isNaN(row)
    ? undefined
    : { column, row };
}
