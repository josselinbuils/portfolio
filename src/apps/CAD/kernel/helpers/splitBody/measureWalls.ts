import { type Point2 } from '../../../types/Feature';
import { FeatureError } from '../FeatureError';
import { GAP, getExit } from './rays';
import { type SliceLine } from './sliceMesh';

/** Where there is no inside, the box only keeps an edge on both sides of the lip. */
const MAX_EDGE = 3;
/** Of the outline, where the walls may be too thin: the lip stops there. */
const MAX_THIN_PART = 0.1;
/** What a printer can make. */
const MIN_PART = 0.4;
/** Between the points of an outline, which are seldom right in front of a wall. */
const STEP = 1.87;

/** Point of the outline of a body. */
export type OutlinePoint = {
  /** Of the outline around it. */
  length: number;
  /** Goes out of the body. */
  normal: Point2;
  /** The whole one. */
  outline: SliceLine[];
  point: Point2;
};

type Wall = { isFull: boolean; length: number; thickness: number };

/** Spreads points along some lines. */
export function getOutlinePoints(
  lines: SliceLine[],
  outline = lines,
): OutlinePoint[] {
  return lines.flatMap(({ end, start }) => {
    const [x, y] = [end[0] - start[0], end[1] - start[1]];
    const length = Math.hypot(x, y);
    const count = Math.ceil(length / STEP);

    return Array.from({ length: count }, (_, index): OutlinePoint => {
      const position = (index + 0.5) / count;

      return {
        length: length / count,
        normal: [y / length, -x / length],
        outline,
        point: [start[0] + position * x, start[1] + position * y],
      };
    });
  });
}

/** Whether the inside of a body ends between the slices, given from the top. */
export function hasFloor(
  points: OutlinePoint[],
  slices: SliceLine[][],
): boolean {
  const hollowPoints = points.filter(
    (item) => !getWall(slices[0], item).isFull,
  );
  const fullPoints = hollowPoints.filter(
    (item) => getWall(slices.at(-1)!, item).isFull,
  );

  return getLength(fullPoints) > getLength(hollowPoints) / 2;
}

/** Finds what the box keeps of its walls, on the outside of the lip. */
export function shareWalls(
  points: OutlinePoint[],
  slices: SliceLine[][],
  gap: number,
): number {
  const walls = points.flatMap((item) =>
    slices.map((lines) => {
      const wall = getWall(lines, item);

      return {
        ...wall,
        minThickness: wall.isFull
          ? 3 * MIN_PART + 2 * gap
          : 2 * (MIN_PART + gap),
      };
    }),
  );
  const getRoom = ({ minThickness, thickness }: (typeof walls)[number]) =>
    // Enough for the meshes, which are not exact
    (thickness + 1e-3) / minThickness;

  // From the worst one
  walls.sort((a, b) => getRoom(a) - getRoom(b));
  const thinLength = MAX_THIN_PART * getLength(walls);
  let length = 0;
  const thinnest = walls.find((wall) => (length += wall.length) > thinLength)!;

  if (thinnest.thickness === 0) {
    throw new FeatureError(
      'The walls lean too much for this lip. Make it shorter.',
    );
  }
  if (getRoom(thinnest) < 1) {
    const { minThickness, thickness } = thinnest;

    throw new FeatureError(
      `The wall is ${format(Math.floor, thickness)} mm thick there. A lip needs at least ${format(Math.ceil, minThickness)} mm.`,
    );
  }
  return Math.min(
    ...walls
      .filter((wall) => getRoom(wall) >= 1)
      .map(({ isFull, thickness }) =>
        isFull ? Math.min((thickness - 2 * gap) / 3, MAX_EDGE) : thickness / 2,
      ),
  );
}

/** With one decimal, on the safe side. */
function format(round: (value: number) => number, value: number): string {
  return (round(Number((10 * value).toFixed(3))) / 10).toFixed(1);
}

function getLength(items: { length: number }[]): number {
  return items.reduce((sum, { length }) => sum + length, 0);
}

/** The body may go on up to its outline on the other side. */
function getWall(
  lines: SliceLine[],
  { length, normal: [x, y], outline, point }: OutlinePoint,
): Wall {
  const [wallEnd, end] = [lines, outline].map((items) =>
    getExit(items, point, [-x, -y]),
  );

  return {
    isFull: end.isOuter === true && end.distance <= wallEnd.distance + GAP,
    length,
    thickness: Math.min(wallEnd.distance, end.distance),
  };
}
