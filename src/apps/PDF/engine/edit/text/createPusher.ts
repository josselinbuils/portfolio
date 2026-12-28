import { type AnnotationId } from '../../../types/Annotation';
import { type Point } from '../../../types/Geometry';
import { type TextLine } from '../../../types/Text';
import { invert, transformPoint } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { createAnnotationMover } from '../../document/annotations/createAnnotationMover';
import { type MovePlace, setMove } from '../../document/links/movedPlaces';
import { createObjectMover } from '../content/createObjectMover';
import { type PageContent } from '../content/PageContent';
import { type PageText } from '../content/readPageText';
import { canMove } from '../content/transformObject';
import { findFollowing, type PlacedParagraph } from './helpers/findFollowing';
import { findPlaceRoom } from './helpers/findPlaceRoom';
import { readPlacedItems } from './helpers/readPlacedItems';

/** Moves what is under a paragraph. */
export type Pusher = {
  /** How far to move it when the paragraph is higher by `growth`: less when there is not enough room, by whole lines. */
  getShift: (growth: number) => number;
  /** Whether the paragraph then goes over some of it, for lack of room under it. */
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
 * to move safely. The text and the objects are those of the page without it,
 * the upright texts being in the direction of `line`.
 */
export function createPusher(
  content: PageContent,
  text: PageText,
  line: TextLine,
  paragraph: PlacedParagraph,
  objects: PageObjectHandle[],
): Pusher | undefined {
  const { engine, page, pdfium } = content;

  if (Math.abs(line.angle) > MAX_ANGLE) {
    return undefined;
  }
  const { box: ownBox, kind, spacing } = paragraph;
  const items = readPlacedItems(content, text, line, objects);
  const bottom = ownBox.y + ownBox.height;
  const rooms = findFollowing(paragraph, items, page.box);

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
  const things = items.filter(({ type }) => type !== 'mark');
  const nextY = Math.min(
    ...things.filter((item) => rooms.has(item)).map(({ box }) => box.y),
  );
  // An added text first takes the blank that it was put in, but for a line
  const blank = kind === 'added' ? Math.max(0, nextY - bottom - spacing) : 0;
  const stops = [
    { box: ownBox, room: 0 },
    ...things
      // Neither the turned texts nor what is behind the paragraph
      .filter(
        ({ box, line: row, type }) =>
          (row || type === 'drawing') &&
          (box.y > ownBox.y || box.y + box.height < bottom),
      )
      .map((item) => ({ box: item.box, room: rooms.get(item) ?? 0 })),
  ];
  let current = 0;

  const getVector = (distance: number): Point => ({
    x: (below.x - origin.x) * distance,
    y: (below.y - origin.y) * distance,
  });
  const movePlace: MovePlace = ({ x, y }) => {
    const shown = transformPoint(page.matrix, { x: x ?? 0, y });
    const vector = getVector(
      Math.min(
        current,
        findPlaceRoom(stops, {
          x: x === undefined ? undefined : shown.x,
          y: shown.y,
        }),
      ),
    );
    return { x: x === undefined ? undefined : x + vector.x, y: y + vector.y };
  };

  const hasRoom = (growth: number) => growth - blank <= maxShift + TOLERANCE;

  return {
    getShift: (growth) =>
      hasRoom(growth)
        ? Math.max(0, growth - blank)
        : Math.floor((maxShift + TOLERANCE) / spacing) * spacing,
    isOver: (growth) =>
      !hasRoom(growth) &&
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
      movers.forEach(({ move, room }) =>
        move(getVector(Math.min(shift, room))),
      );
      current = shift;
      setMove(engine.document, page.id, movePlace, shift > 0);
    },
  };
}
