import { type ObjectEdge, type StructureChange } from '../../types/Workbook';
import { getNewIndex, moveSpan } from './changes';
import { moveAddress } from './moveXml';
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

/** Frames of the comments in the old format, which is not always valid XML. */
function moveNotes(source: string, changes: Changes): string {
  return source.replace(
    /<((?:\w+:)?)shape\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1shape>/g,
    (shape) => {
      const [row, column] = ['Row', 'Column'].map((name) =>
        Number(new RegExp(`:${name}>\\s*(\\d+)\\s*<`).exec(shape)?.[1]),
      );

      if (Number.isNaN(row) || Number.isNaN(column)) {
        return shape;
      }
      const newRow = getNewIndex(row, 'row', changes);
      const newColumn = getNewIndex(column, 'column', changes);

      if (newRow === undefined || newColumn === undefined) {
        return '';
      }
      return shape
        .replace(/(:Row>)[^<]*/, `$1${newRow}`)
        .replace(/(:Column>)[^<]*/, `$1${newColumn}`)
        .replace(/(:Anchor>)([^<]*)/, (_, tag: string, text: string) => {
          // Column, distance, row and distance of a corner, then of the other one.
          const values = text.split(',').map(Number);
          const distances = [newColumn - column, 0, newRow - row, 0];

          return (
            tag +
            values
              .map((value, index) =>
                Math.max(0, value + distances[index % distances.length]),
              )
              .join(', ')
          );
        });
    },
  );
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
