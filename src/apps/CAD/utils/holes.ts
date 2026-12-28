import {
  type EdgeRef,
  type FaceRef,
  type Hole,
  type HoleSize,
  type Point2,
  type SketchPointRef,
  type SketchShape,
} from '../types/Feature';
import { type Body, type BodyMesh, type Plane } from '../types/Model';
import { type BodySelection } from '../types/Selection';
import { add, createPlane, dot, planeToWorld, worldToPlane } from './plane';
import { projectEdge } from './projectEdge';
import { getDistance, getDistanceTo, getPoints } from './sketchEntities';
import { createFaceRef, resolveFace } from './topologyRefs';

/** Horizontal, then vertical. */
const AXES: Point2[] = [
  [1, 0],
  [0, 1],
];
/** Sine of the angle between two edges below which they do not place a hole. */
const CROSSING_MIN = 0.5;
const PRECISION = 1e4;
const TOLERANCE = 1e-3;

/** Gives what the holes are placed from, as it is now. */
export type HoleContext = {
  /** What an edge of a body gives on a plane. */
  getEdge: (ref: EdgeRef, plane: Plane) => SketchShape | undefined;
  getSketch: (id: string) => HoleSketch | undefined;
};

export type HoleSketch = { plane: Plane; shapes: SketchShape[] };

/** What a hole can be placed from on a face. */
export type HoleTargets = {
  /** With the radius of the circles, whose edge also stands for the center. */
  centers: { from: HoleSize['from']; point: Point2; radius?: number }[];
  edges: { ref: EdgeRef; shape: SketchShape }[];
  face: FaceRef;
  plane: Plane;
};

/** In millimetres. */
export type Snapping = {
  gridStep: number;
  /** Whether a click on a circle gives its center. */
  isOnCircles: boolean;
  tolerance: number;
};

/** Endless line that a distance is measured from, along its normal. */
type Line = { normal: Point2; point: Point2 };

/** Places a hole where a face is clicked, from what is close to it. */
export function createHole(
  { centers, edges, face }: HoleTargets,
  point: Point2,
  { gridStep, isOnCircles, tolerance }: Snapping,
): Hole {
  const center = centers
    .map(({ radius, ...item }) => {
      const distance = getDistance(item.point, point);

      return {
        ...item,
        gap:
          isOnCircles && radius
            ? Math.min(distance, Math.abs(distance - radius))
            : distance,
      };
    })
    .filter(({ gap }) => gap < tolerance)
    .toSorted((a, b) => a.gap - b.gap)
    .at(0);

  if (center) {
    const { from } = center;

    return {
      face,
      point: center.point,
      sizes: [
        { distance: 0, from },
        { distance: 0, from },
      ],
    };
  }
  const references = findReferences(edges, point);

  if (!references) {
    return { face, point };
  }
  const lines = references.map(({ line }) => line);
  const [first, second] = lines.map((line) =>
    round(getOffset(line, point), gridStep),
  );

  return {
    face,
    point: intersect(lines, [first, second])!,
    sizes: [
      { distance: first, from: references[0].ref },
      { distance: second, from: references[1].ref },
    ],
  };
}

/** Holes in the middle of the flat faces and of the circles that are selected. */
export function createSelectedHoles(
  selection: BodySelection[],
  bodies: Body[],
  radius: number,
): Hole[] {
  const snapping = {
    gridStep: 1 / PRECISION,
    isOnCircles: false,
    tolerance: TOLERANCE,
  };

  return selection.flatMap((item) => {
    const body = bodies.find(({ id }) => id === item.bodyId);

    if (!body || item.kind === 'body') {
      return [];
    }
    const index =
      item.kind === 'face'
        ? item.index
        : body.faces.findIndex(
            ({ edges, normal }) => normal && edges.includes(item.index),
          );
    const face = createFaceRef({ ...item, index, kind: 'face' }, bodies);

    if (index < 0 || !face) {
      return [];
    }
    const targets = getHoleTargets(face, body, [], radius);
    const point =
      item.kind === 'edge'
        ? targets.centers.find(
            ({ from }) => 'bodyId' in from && from.index === item.index,
          )?.point
        : getMiddlePoint(getTriangles(body, index, targets.plane));

    return point ? [createHole(targets, point, snapping)] : [];
  });
}

/** Undefined once the face no longer exists. */
export function getFacePlane(ref: FaceRef, mesh: BodyMesh): Plane | undefined {
  const { center, normal } = resolveFace(ref, mesh) ?? {};

  return center && normal && createPlane({ center, normal });
}

/** Lines that the sizes of a hole are measured from, unless one of them is lost. */
export function getHoleLines(
  { sizes }: Hole,
  plane: Plane,
  context: HoleContext,
): Line[] | undefined {
  const lines = sizes?.flatMap(
    ({ from }, index) => getLine(from, AXES[index], plane, context) ?? [],
  );
  return lines?.length === AXES.length ? lines : undefined;
}

/** On the plane of its face. */
export function getHolePosition(
  hole: Hole,
  plane: Plane,
  context: HoleContext,
): Point2 {
  const lines = getHoleLines(hole, plane, context);

  return (
    (lines &&
      intersect(
        lines,
        hole.sizes!.map(({ distance }) => distance),
      )) ??
    hole.point
  );
}

/** Leaves out the points where a hole of this radius does not reach the face. */
export function getHoleTargets(
  face: FaceRef,
  body: Body,
  sketches: (HoleSketch & { id: string })[],
  holeRadius: number,
): HoleTargets {
  const plane = createPlane(face);
  const triangles = getTriangles(body, face.index, plane);
  const edges = body.faces[face.index].edges.flatMap((index) => {
    const edge = body.edges[index];
    const shape = projectEdge(body, edge, plane);
    const { center } = edge;
    const count = body.edges.length;

    return shape
      ? [{ ref: { bodyId: body.id, center, count, index }, shape }]
      : [];
  });

  return {
    centers: [
      ...edges
        .filter(({ shape }) => isRound(shape))
        .map(({ ref, shape }) => ({
          from: ref,
          point: getPoints(shape).at(-1)!,
          radius: getRadius(shape),
        }))
        .filter(
          ({ point, radius }) =>
            (radius && radius < holeRadius) || isInside(triangles, point),
        ),
      ...sketches
        .filter((sketch) => isSamePlane(sketch.plane, plane))
        .flatMap(({ id, shapes, ...sketch }) =>
          shapes.flatMap((shape, shapeIndex) =>
            getPoints(shape).map((point, index) => ({
              from: {
                count: shapes.length,
                index,
                kind: 'point' as const,
                shape: shapeIndex,
                sketchId: id,
              },
              point: worldToPlane(plane, planeToWorld(sketch.plane, point)),
              radius: getRadius(shape),
            })),
          ),
        )
        .filter(({ point }) => isInside(triangles, point)),
    ],
    edges,
    face,
    plane,
  };
}

/** Moves a hole away from an edge, on the same side unless the distance is negative. */
export function setHoleDistance(
  hole: Hole,
  index: number,
  distance: number,
  plane: Plane,
  context: HoleContext,
): Hole {
  const sizes = hole.sizes?.map((size, position) =>
    position === index
      ? { ...size, distance: distance * (size.distance < 0 ? -1 : 1) }
      : size,
  ) as Hole['sizes'];
  const newHole = { ...hole, sizes };

  return { ...newHole, point: getHolePosition(newHole, plane, context) };
}

function cross(a: Point2, b: Point2): number {
  return a[0] * b[1] - a[1] * b[0];
}

/** The two closest edges that cross each other, otherwise the largest round edge. */
function findReferences(
  edges: HoleTargets['edges'],
  point: Point2,
): { line: Line; ref: EdgeRef }[] | undefined {
  const lines = edges
    .filter(({ shape }) => shape.type === 'line')
    .map(({ ref, shape }) => ({
      distance: getDistanceTo(
        [shape],
        { index: 0, kind: 'edge', shape: 0 },
        point,
      ),
      line: toLine(shape, AXES[0])!,
      ref,
    }))
    .toSorted((a, b) => a.distance - b.distance);
  const [first] = lines;
  const second = lines.find(
    ({ line }) =>
      Math.abs(cross(first.line.normal, line.normal)) > CROSSING_MIN,
  );

  if (second) {
    return [first, second];
  }
  const largest = edges
    .filter(({ shape }) => isRound(shape))
    .toSorted((a, b) => getSpan(b.shape) - getSpan(a.shape))
    .at(0);

  return (
    largest &&
    AXES.map((axis) => ({
      line: toLine(largest.shape, axis)!,
      ref: largest.ref,
    }))
  );
}

function getLine(
  from: HoleSize['from'],
  axis: Point2,
  plane: Plane,
  { getEdge, getSketch }: HoleContext,
): Line | undefined {
  if ('sketchId' in from) {
    const point = getSketchPoint(from, getSketch(from.sketchId), plane);

    return point && { normal: axis, point };
  }
  const shape = getEdge(from, plane);

  return shape && toLine(shape, axis);
}

/** Undefined when it is in an opening of the face. */
function getMiddlePoint(triangles: Point2[][]): Point2 | undefined {
  const points = triangles.flat();
  const [x, y] = [0, 1].map((axis) => {
    const values = points.map((point) => point[axis]);
    return round(
      values.reduce((a, b) => Math.min(a, b)) / 2 +
        values.reduce((a, b) => Math.max(a, b)) / 2,
      1 / PRECISION,
    );
  });
  return isInside(triangles, [x, y]) ? [x, y] : undefined;
}

function getOffset({ normal, point }: Line, [x, y]: Point2): number {
  return normal[0] * (x - point[0]) + normal[1] * (y - point[1]);
}

/** Undefined for all that is not a whole circle. */
function getRadius(shape: SketchShape): number | undefined {
  return shape.type === 'circle' ? shape.diameter / 2 : undefined;
}

/** A sketch that has more or fewer shapes numbers them differently. */
function getSketchPoint(
  { count, index, shape }: SketchPointRef,
  sketch: HoleSketch | undefined,
  plane: Plane,
): Point2 | undefined {
  const point =
    sketch?.shapes.length === count
      ? getPoints(sketch.shapes[shape]).at(index)
      : undefined;

  return point && worldToPlane(plane, planeToWorld(sketch!.plane, point));
}

/** Radius of a circle or of an arc. */
function getSpan(shape: SketchShape): number {
  const points = getPoints(shape);

  return getRadius(shape) ?? getDistance(points[0], points.at(-1)!);
}

/** Triangles of a flat face, on its plane. */
function getTriangles(
  { faces, triangles, vertices }: Body,
  faceIndex: number,
  plane: Plane,
): Point2[][] {
  const { count, start } = faces[faceIndex];
  const points = Array.from(triangles.subarray(start, start + count), (index) =>
    worldToPlane(plane, [
      vertices[3 * index],
      vertices[3 * index + 1],
      vertices[3 * index + 2],
    ]),
  );
  return Array.from({ length: count / 3 }, (_, index) =>
    points.slice(3 * index, 3 * index + 3),
  );
}

/** Point at a distance from each of two lines. */
function intersect(
  [first, second]: Line[],
  distances: number[],
): Point2 | undefined {
  const divisor = cross(first.normal, second.normal);

  if (Math.abs(divisor) < TOLERANCE) {
    return;
  }
  const [a, b] = [first, second].map(
    ({ normal, point }, index) =>
      normal[0] * point[0] + normal[1] * point[1] + distances[index],
  );

  return [
    (a * second.normal[1] - b * first.normal[1]) / divisor,
    (b * first.normal[0] - a * second.normal[0]) / divisor,
  ];
}

function isInside(triangles: Point2[][], [x, y]: Point2): boolean {
  return triangles.some((corners) => {
    const sides = corners.map((from, index) => {
      const to = corners[(index + 1) % 3];
      return cross(
        [to[0] - from[0], to[1] - from[1]],
        [x - from[0], y - from[1]],
      );
    });
    return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
  });
}

function isRound({ type }: SketchShape): boolean {
  return type === 'arc' || type === 'circle';
}

function isSamePlane(a: Plane, b: Plane): boolean {
  return (
    Math.abs(dot(a.normal, b.normal)) > 1 - TOLERANCE ** 2 &&
    Math.abs(dot(add(a.origin, b.origin, -1), b.normal)) < TOLERANCE
  );
}

function round(value: number, step: number): number {
  return (
    Math.round(Math.round(value / step) * step * PRECISION) / PRECISION + 0
  );
}

/** The same normal whatever the way an edge goes. Undefined for a smooth curve. */
function toLine(shape: SketchShape, axis: Point2): Line | undefined {
  if (isRound(shape)) {
    return { normal: axis, point: getPoints(shape).at(-1)! };
  }
  if (shape.type !== 'line') {
    return;
  }
  const [start, end] = shape.points;
  const length = getDistance(start, end);
  const [x, y] = [(end[1] - start[1]) / length, (start[0] - end[0]) / length];
  const side = x > TOLERANCE || (x > -TOLERANCE && y > 0) ? 1 : -1;

  return { normal: [side * x, side * y], point: start };
}
