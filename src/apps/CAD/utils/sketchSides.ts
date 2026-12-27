import { type Point2, type SketchShape } from '../types/Feature';
import { getArc } from './arc';
import {
  type Bounds,
  getBounds,
  getBulge,
  getPathPoint,
  isArc,
  isInsidePaths,
  isWithin,
  type Path,
} from './paths';
import {
  getOutline,
  getSplinePaths,
  isSamePoint,
  toArc,
} from './sketchEntities';
import { type Controls } from './spline';

/** Line, arc or Bézier curve between two points of a shape. */
export type Side = {
  /** Only for a curve. */
  controls?: Controls;
  /** An arc when it is not 0. */
  height: number;
  points: Point2[];
};

const boundsByShape = new WeakMap<SketchShape, Bounds>();
const pathsByShape = new WeakMap<SketchShape, Path[]>();

export function containsPoint(shape: SketchShape, point: Point2): boolean {
  return (
    isWithin([...point, ...point], getShapeBounds(shape)) &&
    isInsidePaths(point, getPaths(shape))
  );
}

export function createClosedShape(sides: Side[]): SketchShape {
  const usedSides = sides.filter(
    ({ points: [start, end] }) => !isSamePoint(start, end),
  );

  return {
    ...(usedSides.some(({ controls }) => controls) && {
      controls: usedSides.map(({ controls }) => controls),
    }),
    ...(usedSides.some(({ height }) => height !== 0) && {
      heights: usedSides.map(({ height }) => height),
    }),
    points: usedSides.map(({ points: [start] }) => start),
    type: 'polyline',
  };
}

export function getArea(shape: SketchShape): number {
  const paths = getPaths(shape);
  const starts = paths.map((path) => getPathPoint(path, 0));
  const [origin] = starts;

  return Math.abs(
    paths.reduce((sum, path, index) => {
      const [[ax, ay], [bx, by]] = [
        starts[index],
        starts[(index + 1) % paths.length],
      ].map((point) => [point[0] - origin[0], point[1] - origin[1]]);

      return sum + (ax * by - ay * bx) / 2 + getBulge(path);
    }, 0),
  );
}

/** A circle has a single one. */
export function getPaths(shape: SketchShape): Path[] {
  const paths =
    pathsByShape.get(shape) ??
    (shape.type === 'circle' ? [toArc(shape)] : getSides(shape).map(toPath));
  pathsByShape.set(shape, paths);

  return paths;
}

export function getShapeBounds(shape: SketchShape): Bounds {
  const bounds =
    boundsByShape.get(shape) ??
    getPaths(shape)
      .map(getBounds)
      .reduce<Bounds>(
        ([left, bottom, right, top], other) => [
          Math.min(left, other[0]),
          Math.min(bottom, other[1]),
          Math.max(right, other[2]),
          Math.max(top, other[3]),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
      );
  boundsByShape.set(shape, bounds);

  return bounds;
}

/** Without the circles, which have no ends. The ones of a picture are its frame. */
export function getSides(shape: SketchShape): Side[] {
  switch (shape.type) {
    case 'arc':
      return [{ height: shape.height, points: shape.points }];
    case 'circle':
      return [];
    case 'line':
      return [{ height: 0, points: shape.points }];
    case 'picture':
    case 'rectangle':
      return getSides({ points: getOutline(shape), type: 'polyline' });
    case 'polyline': {
      const { controls = [], heights = [], points } = shape;

      return points.map((point, index) => ({
        controls: controls[index],
        height: heights[index] ?? 0,
        points: [point, points[(index + 1) % points.length]],
      }));
    }
    case 'spline':
      return getSplinePaths(shape).map(([start, first, second, end]) => ({
        controls: [first, second],
        height: 0,
        points: [start, end],
      }));
  }
}

/** Whether two sides with the same ends go the same way. */
export function isSameSide(side: Side, other: Side): boolean {
  return isSamePoint(
    ...([side, other].map((item) => getPathPoint(toPath(item), 0.5)) as [
      Point2,
      Point2,
    ]),
  );
}

export function reverseSide<Type extends Side>(side: Type): Type {
  const { controls, height, points } = side;

  return {
    ...side,
    ...(controls && { controls: controls.toReversed() as Controls }),
    // Without negative zeros
    height: -height + 0,
    points: points.toReversed(),
  };
}

export function toPath({ controls, height, points }: Side): Path {
  if (controls) {
    return [points[0], ...controls, points[1]];
  }
  return height === 0 ? points : getArc(points, height);
}

/** The path cannot be a whole circle. */
export function toSide(path: Path): Side {
  const points = [getPathPoint(path, 0), getPathPoint(path, 1)];

  if (isArc(path)) {
    const { radius, sweep } = path;

    return {
      height: -Math.sign(sweep) * radius * (1 - Math.cos(sweep / 2)),
      points,
    };
  }
  return {
    ...(path.length > 2 && { controls: [path[1], path[2]] }),
    height: 0,
    points,
  };
}
