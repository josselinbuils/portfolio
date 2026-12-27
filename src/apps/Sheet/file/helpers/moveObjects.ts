import { type ObjectEdge, type StructureChange } from '../../types/Workbook';
import { getNewIndex, moveSpan } from './changes';
import { moveAddress } from './moveXml';
import { mapNoteShapes, moveNoteShape } from './noteShapes';
import { type PartsEditor } from './PartsEditor';
import { readAnchor } from './readObjects';
import {
  editXml,
  findAll,
  findChild,
  parseXml,
  removeChildren,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from './xml';

type Changes = readonly StructureChange[];

const ANCHORS = ['oneCellAnchor', 'twoCellAnchor'];
const MOVES: Record<string, (source: string, changes: Changes) => string> = {
  comments: moveComments,
  drawing: moveDrawing,
  threadedComment: moveComments,
  vmlDrawing: moveNotes,
};

/** Moves what is over the cells of a sheet, for the changes of its rows and columns. */
export async function moveObjects(
  editor: PartsEditor,
  path: string,
  changes: Changes,
): Promise<void> {
  if (changes.length === 0) {
    return;
  }
  for (const { target, type } of await editor.getRelations(path)) {
    const move = MOVES[type] as (typeof MOVES)[string] | undefined;

    if (move && editor.has(target)) {
      editor.write(target, move(await editor.read(target), changes));
    }
  }
}

/** Comments, removed with their cell. */
function moveComments(source: string, changes: Changes): string {
  const root = parseXml(source);
  const list = findChild(root, 'commentList') ?? root;
  const getAddress = ({ attributes }: XmlNode): string | undefined =>
    moveAddress(attributes.get('ref') ?? '', changes);
  const result = parseXml(
    removeChildren(list, (comment) => getAddress(comment) === undefined),
  );

  return editXml(
    result.source,
    (findChild(result, 'commentList') ?? result).children.map((comment) =>
      updateTag(comment, [['ref', getAddress(comment)]]),
    ),
  );
}

/** Pictures, charts and shapes, which move with the cells under them. */
function moveDrawing(source: string, changes: Changes): string {
  const root = parseXml(source);
  const anchors = ANCHORS.flatMap((name) => findAll(root, name));

  return editXml(
    source,
    anchors.flatMap((anchor) => {
      const { behavior, ...spans } = readAnchor(anchor);

      return (['column', 'row'] as const).flatMap((axis) => {
        const { end, start } = moveSpan(
          spans[`${axis}s`],
          axis,
          behavior,
          changes,
        );

        return [
          ...writeEdge(findChild(anchor, 'from'), axis, start),
          ...writeEdge(findChild(anchor, 'to'), axis, end),
        ];
      });
    }),
  );
}

/** Frames of the notes. */
function moveNotes(source: string, changes: Changes): string {
  return mapNoteShapes(source, (shape, position) => {
    const column = getNewIndex(position.column, 'column', changes);
    const row = getNewIndex(position.row, 'row', changes);

    return column === undefined || row === undefined
      ? ''
      : moveNoteShape(shape, { column, row });
  });
}

function writeEdge(
  corner: undefined | XmlNode,
  axis: StructureChange['axis'],
  { index, offset }: ObjectEdge,
): XmlEdit[] {
  const name = axis === 'row' ? 'row' : 'col';
  const setText = (node: undefined | XmlNode, value: number): XmlEdit[] =>
    node
      ? [{ end: node.contentEnd, start: node.contentStart, text: `${value}` }]
      : [];

  return [
    ...setText(findChild(corner, name), index),
    ...(offset === 0 ? setText(findChild(corner, `${name}Off`), 0) : []),
  ];
}
