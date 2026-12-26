import { type Point2, type Point3, type SketchShape } from '../types/Feature';
import { type BodyMesh, type MeshEdge, type Plane } from '../types/Model';
import { getArc, getArcHeight, getArcRatio } from './arc';
import { getClosestPoint } from './paths';
import { worldToPlane } from './plane';
import { getDistance, getPoints, getSplinePaths } from './sketchEntities';
import { getTurn } from './sketchSizes';

/** How much closer a spline is when it goes through twice as many points, at least. */
const GAIN_MIN = 8;
/** The points of the meshes have 7 digits. */
const MESH_PRECISION = 1e4;
/** Numbers of parts of the splines to try, from the simplest one. */
const SPLINE_COUNTS = [4, 8, 16, 32, 64];
const TOLERANCE = 1e-3;
/** What the size of its body can add to the gap between a spline and its edge. */
const TOLERANCE_WHEN_MOVED = 1e-2;
/** Angle between two segments above which an edge goes back on itself. */
const TURN_MAX = 90;

type Spline = Extract<SketchShape, { type: 'spline' }>;

/** The same for the edges that are on top of each other once projected. */
export function getProjectionKey(shape: SketchShape): string {
  let size = 0;

  if (shape.type === 'arc') {
    size = Math.abs(shape.height);
  } else if (shape.type === 'circle') {
    size = shape.diameter;
  }
  return JSON.stringify([
    shape.type,
    round(size),
    ...getPoints(shape)
      .map((point) => String(point.map((value) => round(value))))
      .sort(),
  ]);
}

/** Whether an edge is seen from its end: there is nothing of it to draw. */
export function isProjectedToPoint(
  body: BodyMesh,
  edge: MeshEdge,
  plane: Plane,
): boolean {
  return isSinglePoint(
    getEdgePoints(body, edge).map((point) => worldToPlane(plane, point)),
  );
}

/** Same as below, from the mesh of a body. */
export function projectEdge(
  body: BodyMesh,
  edge: MeshEdge,
  plane: Plane,
): SketchShape | undefined {
  return projectPoints(
    { knots: edge.knots, points: getEdgePoints(body, edge) },
    plane,
  );
}

/**
 * What an edge gives on the plane of a sketch: a line, an arc, a circle or a
 * spline that is close enough to it. Undefined when it is only a point there, or
 * when it goes back on itself. A spline keeps the number of points of the
 * previous projection, as something may be measured from them.
 */
export function projectPoints(
  { knots, points }: { knots?: Point3[]; points: Point3[] },
  plane: Plane,
  precision = MESH_PRECISION,
  previous?: SketchShape,
): SketchShape | undefined {
  const [flatKnots, flatPoints] = [knots, points].map((items) =>
    items?.map((point) => worldToPlane(plane, point)),
  );
  const shape = findShape(flatPoints!, flatKnots, previous);

  return shape && roundShape(shape, precision);
}

function findShape(
  points: Point2[],
  knots: Point2[] | undefined,
  previous: SketchShape | undefined,
): SketchShape | undefined {
  const isClosed = getDistance(points[0], points.at(-1)!) < TOLERANCE;

  if (isSinglePoint(points)) {
    return;
  }
  return (
    (isClosed ? toCircle(points) : (toLine(points) ?? toArc(points))) ??
    toSpline(points, knots, isClosed, previous)
  );
}

function getEdgePoints(
  { lines }: BodyMesh,
  { count, start }: MeshEdge,
): Point3[] {
  // The lines hold both ends of each segment
  return Array.from({ length: count / 2 + 1 }, (_, index) => {
    const position = 3 * (start + Math.min(2 * index, count - 1));

    return Array.from(lines.slice(position, position + 3)) as Point3;
  });
}

/** Greatest distance between a spline and some points along it. */
function getGap(spline: Spline, points: Point2[]): number {
  const paths = getSplinePaths(spline);
  const getDistanceToPath = (index: number, point: Point2) =>
    index < paths.length
      ? getDistance(getClosestPoint(paths[index], point), point)
      : Infinity;
  let position = 0;

  return Math.max(
    ...points.map((point) => {
      let distance = getDistanceToPath(position, point);

      for (
        let next = getDistanceToPath(position + 1, point);
        next <= distance;
        next = getDistanceToPath(position + 1, point)
      ) {
        distance = next;
        position++;
      }
      return distance;
    }),
  );
}

function isSinglePoint(points: Point2[]): boolean {
  return points.every((point) => getDistance(points[0], point) < TOLERANCE);
}

function isTurningBack(points: Point2[]): boolean {
  const directions = points
    .slice(1)
    .map((point, index): Point2 => [
      point[0] - points[index][0],
      point[1] - points[index][1],
    ])
    .filter((direction) => Math.hypot(...direction) > 1 / MESH_PRECISION);

  return directions
    .slice(1)
    .some(
      (direction, index) =>
        Math.abs(getTurn(directions[index], direction)) > TURN_MAX,
    );
}

/** Without the noise of the points, nor negative zeros. */
function round(value: number, precision = MESH_PRECISION): number {
  return Math.round(value * precision) / precision + 0;
}

function roundShape(shape: SketchShape, precision: number): SketchShape {
  const roundValue = (value: number) => round(value, precision);

  switch (shape.type) {
    case 'circle':
      return {
        ...shape,
        diameter: roundValue(shape.diameter),
        x: roundValue(shape.x),
        y: roundValue(shape.y),
      };
    case 'rectangle':
      return shape;
    default:
      return {
        ...shape,
        ...(shape.type === 'arc' && { height: roundValue(shape.height) }),
        points: shape.points.map((point) => point.map(roundValue) as Point2),
      };
  }
}

function toArc(points: Point2[]): SketchShape | undefined {
  const ends = [points[0], points.at(-1)!];
  const height = getArcHeight(ends, points[Math.floor(points.length / 2)]);
  const arc = height && getArc(ends, height);

  return arc &&
    points.every(
      (point, index) =>
        Math.abs(getDistance(point, arc.center) - arc.radius) < TOLERANCE &&
        (index === 0 ||
          index === points.length - 1 ||
          getArcRatio(arc, point) < 1),
    )
    ? { height, points: ends, type: 'arc' }
    : undefined;
}

function toCircle(points: Point2[]): SketchShape | undefined {
  // The points of a circle are evenly spread, the last one being the first one
  const [x, y] = [0, 1].map(
    (axis) =>
      points.slice(1).reduce((sum, point) => sum + point[axis], 0) /
      (points.length - 1),
  );
  const radius = getDistance(points[0], [x, y]);
  const isCircle =
    radius > TOLERANCE &&
    points.every(
      (point) => Math.abs(getDistance(point, [x, y]) - radius) < TOLERANCE,
    );

  return isCircle ? { diameter: 2 * radius, type: 'circle', x, y } : undefined;
}

function toLine(points: Point2[]): SketchShape | undefined {
  const ends = [points[0], points.at(-1)!];
  const length = getDistance(ends[0], ends[1]);
  // A point between the ends is on the line when it does not make the way longer
  const isStraight = points.every(
    (point) =>
      getDistance(ends[0], point) + getDistance(point, ends[1]) <
      length + TOLERANCE ** 2,
  );

  return isStraight ? { points: ends, type: 'line' } : undefined;
}

/** Goes through some of the points, the other ones telling whether it is close enough. */
function toSpline(
  points: Point2[],
  knots: Point2[] | undefined,
  isClosed: boolean,
  previous?: SketchShape,
): SketchShape | undefined {
  const segmentCount = points.length - 1;
  const countMin = isClosed ? 3 : 1;
  const createSpline = (splinePoints: Point2[]): Spline => ({
    ...(isClosed && { isClosed }),
    points: isClosed ? splinePoints.slice(0, -1) : splinePoints,
    type: 'spline',
  });
  const createEvenSpline = (partCount: number) =>
    createSpline(
      Array.from(
        { length: partCount + 1 },
        (_, index) => points[Math.round((index * segmentCount) / partCount)],
      ),
    );
  // The exact one when the edge comes from a spline of a sketch
  const exactSpline =
    knots && knots.length > 2 ? createSpline(knots) : undefined;

  if (isTurningBack(points) || segmentCount < countMin) {
    return;
  }
  if (previous?.type === 'spline') {
    const { length } = previous.points;
    const partCount = length - (previous.isClosed ? 0 : 1);

    if ((previous.isClosed ?? false) !== isClosed || partCount > segmentCount) {
      return;
    }
    const spline =
      exactSpline?.points.length === length
        ? exactSpline
        : createEvenSpline(partCount);

    return getGap(spline, points) < TOLERANCE_WHEN_MOVED ? spline : undefined;
  }
  const countMax = Math.max(Math.floor(segmentCount / 2), countMin);
  const spline = [
    ...(exactSpline ? [exactSpline] : []),
    ...SPLINE_COUNTS.filter((count) => count < countMax).map(createEvenSpline),
  ].find((candidate) => getGap(candidate, points) < TOLERANCE);

  if (spline) {
    return spline;
  }
  // No point is left to check the one that goes through all of them
  const lastSpline = createEvenSpline(countMax);
  const gap = getGap(lastSpline, points);

  if (gap < TOLERANCE) {
    return lastSpline;
  }
  return gap < GAIN_MIN * TOLERANCE
    ? createEvenSpline(segmentCount)
    : undefined;
}
