import { type Point2, type SketchContent } from '../types/Feature';
import { getBounds, isWithin } from './paths';
import { createPointNumbers } from './pointNumbers';
import { type ClosedShape, getSketchCurves } from './sketchCurves';
import { getOutline } from './sketchEntities';
import {
  containsPoint,
  createClosedShape,
  isSameSide,
  reverseSide,
  type Side,
} from './sketchSides';

/** Side of a loop, between two numbered points. */
type LoopSide = Side & { curve: number; ends: number[]; rank: number };

/** Tells whether a point is filled. By default, a shape inside of another one is its hole. */
export function createFillTest(
  uncutShapes: ClosedShape[],
  profiles?: number[],
): (point: Point2) => boolean {
  const outlines = uncutShapes.map(({ shape }) => getOutline(shape));
  const bounds = outlines.map(getBounds);
  // From the outside to the inside: a hole can itself contain another shape
  const layers = uncutShapes
    .map(({ shape }, index) => {
      const depth = outlines.filter(
        (outline, otherIndex) =>
          otherIndex !== index &&
          isWithin(bounds[index], bounds[otherIndex]) &&
          outlines[index].every((point) => isInsideOutline(point, outline)),
      ).length;

      return {
        depth,
        isFilled: profiles ? profiles.includes(index) : depth % 2 === 0,
        shape,
      };
    })
    .sort(
      (a, b) => b.depth - a.depth || Number(b.isFilled) - Number(a.isFilled),
    );

  return (point) =>
    layers.find(({ shape }) => containsPoint(shape, point))?.isFilled ?? false;
}

/**
 * Closed shapes as they are drawn, without cutting them where they cross: the
 * lines and the arcs whose ends meet form polylines. It tells what is filled by
 * default, and what the first version of the documents calls a profile.
 */
export function getUncutShapes(sketch: SketchContent): ClosedShape[] {
  const { closedShapes, curves, openCurves } = getSketchCurves(sketch);
  const { getNumber } = createPointNumbers();
  const uncutShapes = [...closedShapes];
  let sides = removeOpenSides(
    openCurves
      .map((curve): LoopSide => {
        const { rank, side } = curves[curve];
        return {
          ...side!,
          curve,
          ends: side!.points.map(getNumber),
          rank,
        };
      })
      .filter(
        (side, index, others) =>
          others.findIndex(
            (other) =>
              other.ends.every((end) => side.ends.includes(end)) &&
              isSameSide(other, side),
          ) === index,
      ),
  );

  while (sides.length > 0) {
    const sidesByEnd = groupByEnd(sides);
    const path = [sides[0]];
    let start = -1;

    // There is always a next side, so it ends up on a point already seen
    while (start < 0) {
      const [, end] = path[path.length - 1].ends;
      const next = sidesByEnd
        .get(end)!
        .find(({ curve }) => !path.some((side) => side.curve === curve))!;
      const side =
        next.ends[0] === end
          ? next
          : { ...reverseSide(next), ends: next.ends.toReversed() };

      path.push(side);
      start = path.findIndex(({ ends }) => ends[0] === side.ends[1]);
    }
    const loop = path.slice(start);
    const loopCurves = loop.map(({ curve }) => curve);

    uncutShapes.push({
      curves: loopCurves,
      rank: Math.min(...loop.map(({ rank }) => rank)),
      shape: createClosedShape(loop),
    });
    sides = removeOpenSides(
      sides.filter(({ curve }) => !loopCurves.includes(curve)),
    );
  }

  // In the order they were drawn, so that a new shape does not renumber them
  return uncutShapes.sort((a, b) => a.rank - b.rank);
}

function groupByEnd(sides: LoopSide[]): Map<number, LoopSide[]> {
  const sidesByEnd = new Map<number, LoopSide[]>();

  sides.forEach((side) =>
    side.ends.forEach((end) =>
      sidesByEnd.set(end, [...(sidesByEnd.get(end) ?? []), side]),
    ),
  );
  return sidesByEnd;
}

/** Even-odd rule. */
function isInsideOutline([x, y]: Point2, outline: Point2[]): boolean {
  let isInside = false;

  outline.forEach(([ax, ay], index) => {
    const [bx, by] = outline.at(index - 1) as Point2;

    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      isInside = !isInside;
    }
  });
  return isInside;
}

/** Leaves the sides that have another one at each end. */
function removeOpenSides(sides: LoopSide[]): LoopSide[] {
  const sidesByEnd = groupByEnd(sides);
  const kept = sides.filter(({ ends }) =>
    ends.every((end) => sidesByEnd.get(end)!.length > 1),
  );
  return kept.length < sides.length ? removeOpenSides(kept) : kept;
}
