import { type AnnotationId } from '../../../types/Annotation';
import { type Point } from '../../../types/Geometry';
import { type TextLine } from '../../../types/Text';
import { invert, transformPoint } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { createAnnotationMover } from '../../document/annotations/createAnnotationMover';
import { createObjectMover } from '../content/createObjectMover';
import { type PageContent } from '../content/PageContent';
import { type PageText } from '../content/readPageText';
import { canMove } from '../content/transformObject';
import { findFollowing } from './helpers/findFollowing';
import { type Paragraph } from './helpers/findParagraph';
import { getLetterBox, readPlacedItems } from './helpers/readPlacedItems';

/** Moves what is under a paragraph. */
export type Pusher = {
  /** How far to move it when the paragraph is higher by `growth`: less when there is not enough room, by whole lines. */
  getShift: (growth: number) => number;
  /** Whether the paragraph then goes over some of it, where it was pushed to. */
  isOver: (growth: number) => boolean;
  /** Puts it at a distance from where it was at first, in points. */
  push: (shift: number) => void;
};

/** In degrees. */
const MAX_ANGLE = 0.05;
/** In points. */
const TOLERANCE = 0.5;

/**
 * Nothing when the page is not simple enough for what is under the paragraph
 * to move safely. The places of its rows are from `line`, and `objects` are the
 * ones that the page draws without it.
 */
export function createPusher(
  content: PageContent,
  text: PageText,
  line: TextLine,
  { end, rows, spacing, start }: Paragraph,
  objects: PageObjectHandle[],
): Pusher | undefined {
  const { engine, page, pdfium } = content;

  if (Math.abs(line.angle) > MAX_ANGLE) {
    return undefined;
  }
  const lastRow = rows[rows.length - 1];
  const x = Math.min(start, rows[0].start);
  const { y } = getLetterBox(line, rows[0]);
  const { height, y: lastY } = getLetterBox(line, lastRow);
  const items = readPlacedItems(
    content,
    text,
    line,
    rows.map((row) => row.line),
    objects,
  );
  const bottom = lastY + height;
  const rooms = findFollowing(
    {
      baseline: line.y + lastRow.baseline,
      box: { height: bottom - y, width: end - x, x: line.x + x, y },
      size: lastRow.size,
      spacing,
    },
    items,
    page.box,
  );

  if (!rooms) {
    return undefined;
  }
  const objectRooms = new Map<PageObjectHandle, number>();
  const annotationRooms = new Map<AnnotationId, number>();
  const pageObjects = new Set(objects);

  rooms.forEach((room, { annotationId, objects: ownObjects }) => {
    ownObjects.forEach((object) =>
      objectRooms.set(object, Math.min(room, objectRooms.get(object) ?? room)),
    );

    if (annotationId !== undefined) {
      annotationRooms.set(annotationId, room);
    }
  });

  if (
    !objectRooms
      .keys()
      .every((object) => pageObjects.has(object) && canMove(content, object)) ||
    // Such as a line of letters that goes on in another column
    items.some(
      (item) =>
        !rooms.has(item) &&
        item.objects.some((object) => objectRooms.has(object)),
    )
  ) {
    return undefined;
  }
  const inverse = invert(page.matrix);
  const origin = transformPoint(inverse, { x: 0, y: 0 });
  const below = transformPoint(inverse, { x: 0, y: 1 });
  const maxShift = Math.max(0, ...rooms.values());
  const movers: { move: (distance: Point) => void; room: number }[] = [
    ...[...objectRooms].map(([object, room]) => ({
      move: createObjectMover(pdfium, object),
      room,
    })),
    ...[...annotationRooms].map(([id, room]) => ({
      move: createAnnotationMover(engine, page.id, id),
      room,
    })),
  ];
  let current = 0;

  return {
    getShift: (growth) =>
      growth <= maxShift + TOLERANCE
        ? Math.max(0, growth)
        : Math.floor((maxShift + TOLERANCE) / spacing) * spacing,
    isOver: (growth) =>
      rooms
        .entries()
        .some(
          ([{ box }, room]) =>
            box.y + Math.min(current, room) < bottom + growth - TOLERANCE,
        ),
    push: (shift) => {
      if (shift === current) {
        return;
      }
      movers.forEach(({ move, room }) => {
        const distance = Math.min(shift, room);

        move({
          x: (below.x - origin.x) * distance,
          y: (below.y - origin.y) * distance,
        });
      });
      current = shift;
    },
  };
}
