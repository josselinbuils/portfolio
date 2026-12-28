import { drawFace, mixFill } from './drawRelief';
import { type Point } from './getPoint';
import { type Look } from './looks';

type Slice = Point & {
  end: number;
  explosion: number;
  look: Look;
  sine: number;
  start: number;
};

/** Between the points of an arc, in radians. */
const ARC_STEP = 0.05;
const SHADE = 0.75;

/** Draws the sides of the slices of a pie that is seen from above, before their tops. */
export function drawPieWalls(
  context: CanvasRenderingContext2D,
  slices: readonly Slice[],
  { radius, tilt, wall }: { radius: number; tilt: number; wall: number },
): void {
  const hasGaps = slices.some(({ explosion }) => explosion > 0);

  for (const { end, look, start, x, y } of slices.toSorted(
    (a, b) => a.sine - b.sine,
  )) {
    const shadedLook = {
      ...look,
      fill: look.fill && mixFill(look.fill, '#000000', SHADE),
    };
    const getEdge = (angle: number): Point => ({
      x: x + Math.cos(angle) * radius,
      y: y + Math.sin(angle) * radius * tilt,
    });
    const drawWall = (points: readonly Point[]): void => {
      drawFace(
        context,
        [
          ...points,
          ...points.toReversed().map((point) => ({
            ...point,
            y: point.y + wall,
          })),
        ],
        shadedLook,
      );
    };

    // The straight sides that face the reader
    if (hasGaps && Math.cos(start) < 0) {
      drawWall([{ x, y }, getEdge(start)]);
    }
    if (hasGaps && Math.cos(end) > 0) {
      drawWall([{ x, y }, getEdge(end)]);
    }
    getFrontArcs(start, end).forEach(([first, last]) => {
      const count = Math.ceil((last - first) / ARC_STEP);

      drawWall(
        Array.from({ length: count + 1 }, (_, index) =>
          getEdge(first + ((last - first) * index) / count),
        ),
      );
    });
  }
}

/** The parts of an arc that are in the lower half of the turn. */
function getFrontArcs(
  start: number,
  end: number,
): [first: number, last: number][] {
  const firstTurn = Math.floor(start / (2 * Math.PI));

  return [0, 1, 2].flatMap((turn) => {
    const base = (firstTurn + turn) * 2 * Math.PI;
    const first = Math.max(start, base);
    const last = Math.min(end, base + Math.PI);

    return last - first > 1e-6 ? [[first, last]] : [];
  });
}
