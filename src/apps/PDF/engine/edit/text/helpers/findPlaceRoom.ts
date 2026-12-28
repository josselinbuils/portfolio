import { type Box } from '../../../../types/Geometry';
import { type Place } from '../../../document/links/movedPlaces';

/** Something of the page, with how far it can go down. */
export type Stop = { box: Box; room: number };

/** Between a place and what it shows, in points. */
const MAX_LEFT_GAP = 20;
/** A thing of another column can be closer in height. */
const SIDE_WEIGHT = 4;

/** How far a place that a link leads to can go down with what it shows: the nearest thing under it. */
export function findPlaceRoom(stops: Stop[], { x, y }: Place): number {
  const under = stops.filter(({ box }) => box.y + box.height / 2 >= y);
  // Many links are written with the left edge of the page: only their height counts
  const hasColumn =
    x !== undefined && stops.some(({ box }) => box.x <= x + MAX_LEFT_GAP);
  const distances = under.map(
    ({ box }) =>
      Math.abs(box.y - y) +
      (hasColumn
        ? SIDE_WEIGHT * Math.max(0, box.x - x, x - box.x - box.width)
        : 0),
  );

  return under.at(distances.indexOf(Math.min(...distances)))?.room ?? 0;
}
