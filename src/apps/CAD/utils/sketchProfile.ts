import {
  type Point2,
  type SketchContent,
  type SketchShape,
} from '../types/Feature';
import { getClosestPoint, isWithin } from './paths';
import {
  createSketchAreas,
  type Outlines,
  type SketchAreas,
} from './sketchAreas';
import { GAP_MAX, getDistance, getMiddle, getOutline } from './sketchEntities';
import {
  containsPoint,
  getArea,
  getPaths,
  getShapeBounds,
} from './sketchSides';
import { createFillTest } from './uncutShapes';

type CachedAreas = SketchAreas & {
  constraints: SketchContent['constraints'];
  defaultProfiles?: number[];
};

const cache = new WeakMap<SketchShape[], CachedAreas>();

/**
 * Areas that the shapes of a sketch surround, each one being cut where another
 * one crosses it. The construction shapes and what only follows a body are left
 * out. Their order only depends on the shapes around them, not on the sizes.
 */
export function getClosedShapes(sketch: SketchContent): SketchShape[] {
  return getSketchAreas(sketch).areas.map(({ shape }) => shape);
}

/** Areas to fill when none was picked: what the shapes cover, except their holes. */
export function getDefaultProfiles(sketch: SketchContent): number[] {
  const sketchAreas = getSketchAreas(sketch);

  if (!sketchAreas.defaultProfiles) {
    const { areas, uncutShapes } = sketchAreas;
    const isFilled = createFillTest(uncutShapes);
    const depths = getNestingDepths(areas.map(({ shape }) => shape));

    sketchAreas.defaultProfiles = areas.flatMap(({ innerPoint }, index) =>
      (
        uncutShapes.length > 0
          ? isFilled(innerPoint)
          : // Only lines that cross each other
            depths[index] % 2 === 0
      )
        ? [index]
        : [],
    );
  }
  return sketchAreas.defaultProfiles;
}

/** Outlines of what is filled as a whole, and of its holes. */
export function getFilledOutlines(
  sketch: SketchContent,
  profiles = getDefaultProfiles(sketch),
): Outlines {
  const { areas, getOutlines } = getSketchAreas(sketch);

  return getOutlines(areas.map((_, index) => profiles.includes(index)));
}

/**
 * Number of shapes each shape is inside of. Odd ones are holes: a circle inside
 * a rectangle cuts it.
 */
export function getNestingDepths(shapes: SketchShape[]): number[] {
  const areas = shapes.map(getArea);
  const outlines = shapes.map(getOutline);

  return shapes.map(
    (shape, index) =>
      shapes.filter(
        (other, otherIndex) =>
          areas[otherIndex] > areas[index] &&
          isWithin(getShapeBounds(shape), getShapeBounds(other), GAP_MAX) &&
          isInside(outlines[index], other),
      ).length,
  );
}

export function getSketchAreas(sketch: SketchContent): CachedAreas {
  const { constraints, shapes } = sketch;
  let areas = cache.get(shapes);

  if (!areas || areas.constraints !== constraints) {
    areas = { ...createSketchAreas(sketch), constraints };
    cache.set(shapes, areas);
  }
  return areas;
}

/** Each outline with its holes. */
export function groupOutlines(
  outlines: SketchShape[],
): { holes: SketchShape[]; outline: SketchShape }[] {
  const depths = getNestingDepths(outlines);

  return outlines.flatMap((outline, index) =>
    depths[index] % 2 === 0
      ? [
          {
            holes: outlines.filter(
              (hole, holeIndex) =>
                depths[holeIndex] === depths[index] + 1 &&
                isInside(getOutline(hole), outline),
            ),
            outline,
          },
        ]
      : [],
  );
}

function isInside(outline: Point2[], shape: SketchShape): boolean {
  const points = outline.flatMap((point, index) => [
    point,
    getMiddle(point, outline.at(index - 1)!),
  ]);
  const isOnSide = (point: Point2) =>
    getPaths(shape).some(
      (path) => getDistance(getClosestPoint(path, point), point) < GAP_MAX,
    );

  // They may have a corner or a part of a side in common
  return (
    points.every((point) => containsPoint(shape, point) || isOnSide(point)) &&
    points.some((point) => containsPoint(shape, point) && !isOnSide(point))
  );
}
