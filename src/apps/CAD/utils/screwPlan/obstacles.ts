import { type Point3 } from '../../types/Feature';
import { type Body, type BodyMesh } from '../../types/Model';
import { cross, dot, subtract } from '../plane';
import { type Axis } from './findHoles';

/** An axis with one of the directions across it. */
export type Frame = Axis & { x: Point3 };

/** From where to where something is in the way along an axis. */
export type Range = [number, number];

/** What goes along the axis: a disc, or a hexagon turned by an angle, between two flat sides. */
export type Section = { angle?: number; width: number };

export type Triangle = {
  /** Positions across the axis, then along it. */
  corners: [Point3, Point3, Point3];
  /** Distances from the axis of its closest point and of its furthest one. */
  far: number;
  near: number;
  /** Its lowest point and its highest one. */
  range: Range;
};

/** A part may be as wide as its hole. */
const PLAY = 0.05;
/** Two parts that touch each other are not in the way. */
const TOLERANCE = 0.02;

/** Lowest and highest corners of the box around each body. */
const boxes = new WeakMap<BodyMesh['faces'], [Point3, Point3]>();

/** Where the top of a countersunk head is once its cone touches something, between two positions. */
export function findConeSeat(
  triangles: Triangle[],
  width: number,
  [start, end]: Range,
): number {
  return triangles
    .filter(
      ({ near, range }) =>
        near < width / 2 && range[1] >= start && range[0] <= end,
    )
    .flatMap((triangle) =>
      cutByDisc(triangle, width / 2).map((point) => [getSize(point), point[2]]),
    )
    .filter(([, height]) => height >= start && height <= end)
    .reduce(
      (seat, [distance, height]) =>
        Math.min(seat, height + distance - width / 2),
      end,
    );
}

/** Where the bodies are in the way of a section. */
export function findObstacles(
  triangles: Triangle[],
  { angle, width }: Section,
): Range[] {
  const radius = width / 2 - PLAY;
  const reach = angle === undefined ? radius : getCornerWidth(2 * radius) / 2;
  const ranges: Range[] = [];

  for (const triangle of triangles) {
    const { far, near, range } = triangle;

    if (near > reach) {
      continue;
    }
    // Inside of the section, or as high everywhere
    if (far < radius || (near < radius && range[1] - range[0] < 1e-6)) {
      ranges.push(range);
      continue;
    }
    const heights = (
      angle === undefined
        ? cutByDisc(triangle, radius)
        : cutByHexagon(triangle, radius, angle)
    ).map(([, , height]) => height);

    if (heights.length > 0) {
      ranges.push([Math.min(...heights), Math.max(...heights)]);
    }
  }
  return ranges;
}

/** Where the flat side of a part comes against something, on its way back from a position along the axis. */
export function findSeat(
  obstacles: Range[],
  position: number,
  height: number,
): number {
  const starts = obstacles
    .filter(
      ([start, end]) =>
        start < position - TOLERANCE && end > position - height + TOLERANCE,
    )
    .map(([start]) => start);

  return starts.length > 0
    ? findSeat(obstacles, Math.min(...starts), height)
    : position;
}

export function getBodiesAround(
  bodies: Body[],
  frame: Frame,
  distance: number,
): Body[] {
  return bodies.filter((body) => isAround(getBox(body), frame, distance));
}

/** Of a hexagon, from the one between two flat sides. */
export function getCornerWidth(width: number): number {
  return width / Math.cos(Math.PI / 6);
}

/** The ones that are at less than a distance from the axis. */
export function getTrianglesAround(
  bodies: Body[],
  { direction, origin, x }: Frame,
  distance: number,
): Triangle[] {
  const sides = [x, cross(direction, x), direction];
  const starts = sides.map((side) => dot(origin, side));
  const result: Triangle[] = [];

  for (const { triangles, vertices } of bodies) {
    const places = new Float64Array(vertices.length);

    for (let index = 0; index < vertices.length; index += 3) {
      for (let side = 0; side < 3; side++) {
        places[index + side] =
          vertices[index] * sides[side][0] +
          vertices[index + 1] * sides[side][1] +
          vertices[index + 2] * sides[side][2] -
          starts[side];
      }
    }
    const isFar = (a: number, b: number, c: number) =>
      Math.min(places[a], places[b], places[c]) > distance ||
      Math.max(places[a], places[b], places[c]) < -distance;
    const place = (index: number): Point3 => [
      places[index],
      places[index + 1],
      places[index + 2],
    ];

    for (let index = 0; index < triangles.length; index += 3) {
      const a = 3 * triangles[index];
      const b = 3 * triangles[index + 1];
      const c = 3 * triangles[index + 2];

      if (isFar(a, b, c) || isFar(a + 1, b + 1, c + 1)) {
        continue;
      }
      const corners: Triangle['corners'] = [place(a), place(b), place(c)];
      const near = contains(corners, 0, 0)
        ? 0
        : Math.min(
            getDistance(corners[0], corners[1]),
            getDistance(corners[1], corners[2]),
            getDistance(corners[2], corners[0]),
          );

      if (near < distance) {
        const heights = corners.map(([, , height]) => height);

        result.push({
          corners,
          far: Math.max(...corners.map(getSize)),
          near,
          range: [Math.min(...heights), Math.max(...heights)],
        });
      }
    }
  }
  return result;
}

/** Seen from the other end. */
export function reverse(ranges: Range[]): Range[] {
  return ranges.map(([start, end]) => [-end, -start]);
}

export function reverseFrame({ direction, origin, x }: Frame): Frame {
  return { direction: subtract([0, 0, 0], direction), origin, x };
}

export function reverseTriangle(triangle: Triangle): Triangle {
  const { corners, range } = triangle;

  return {
    ...triangle,
    corners: corners.map(([x, y, height]) => [
      x,
      -y,
      -height,
    ]) as Triangle['corners'],
    range: reverse([range])[0],
  };
}

/** Whether the axis, or what is parallel to it, goes through a triangle. */
function contains([a, b, c]: Triangle['corners'], x: number, y: number) {
  const first = getSide(a, b, x, y);
  const second = getSide(b, c, x, y);
  const third = getSide(c, a, x, y);

  // A triangle that is along the axis has no inside
  return (
    Math.abs(first + second + third) > 1e-9 &&
    ((first >= 0 && second >= 0 && third >= 0) ||
      (first <= 0 && second <= 0 && third <= 0))
  );
}

/** Points of a triangle that are in a disc, with the lowest one, the highest one and the closest ones to the axis. */
function cutByDisc({ corners }: Triangle, radius: number): Point3[] {
  const [a, b, c] = corners;
  const normal = cross(subtract(b, a), subtract(c, a));
  const slope = Math.hypot(normal[0], normal[1]);
  // Where the edge of the disc is the highest and the lowest on the plane of the triangle
  const [x, y] =
    slope > 1e-9
      ? [(radius * normal[0]) / slope, (radius * normal[1]) / slope]
      : [radius, 0];
  const ends = [
    [x, y],
    [-x, -y],
  ]
    .filter(([endX, endY]) => contains(corners, endX, endY))
    .map(([endX, endY]): Point3 => [
      endX,
      endY,
      a[2] -
        (normal[0] * (endX - a[0]) + normal[1] * (endY - a[1])) / normal[2],
    ]);

  return [
    ...corners.filter((corner) => getSize(corner) <= radius),
    ...getEdges(corners).flatMap((edge) => {
      const nearest = interpolate(...edge, getNearestRatio(...edge));
      const depth = radius ** 2 - getSize(nearest) ** 2;

      return depth < 0
        ? []
        : [
            nearest,
            ...edge
              .filter((corner) => getSize(corner) > radius)
              .map((corner) => {
                const [x1, y1] = nearest;
                const [x2, y2] = [corner[0] - x1, corner[1] - y1];
                const square = x2 ** 2 + y2 ** 2;
                const slant = x1 * x2 + y1 * y2;

                // Where it goes out of the disc
                return interpolate(
                  nearest,
                  corner,
                  (Math.sqrt(slant ** 2 + square * depth) - slant) / square,
                );
              }),
          ];
    }),
    ...ends,
  ];
}

/** The corners of the part of a triangle that is in a hexagon. */
function cutByHexagon(
  { corners }: Triangle,
  radius: number,
  angle: number,
): Point3[] {
  return Array.from(
    { length: 6 },
    (_, index) => angle + (index * Math.PI) / 3,
  ).reduce<Point3[]>((points, turn) => {
    const getDepth = ([x, y]: Point3) =>
      radius - x * Math.cos(turn) - y * Math.sin(turn);

    return points.flatMap((point, index) => {
      const next = points[(index + 1) % points.length];
      const [depth, nextDepth] = [getDepth(point), getDepth(next)];
      const inside = depth >= 0 ? [point] : [];

      return depth * nextDepth < 0
        ? [...inside, interpolate(point, next, depth / (depth - nextDepth))]
        : inside;
    });
  }, corners);
}

function getBox({ faces, vertices }: BodyMesh): [Point3, Point3] {
  const knownBox = boxes.get(faces);

  if (knownBox) {
    return knownBox;
  }
  const min: Point3 = [Infinity, Infinity, Infinity];
  const max: Point3 = [-Infinity, -Infinity, -Infinity];

  vertices.forEach((value, index) => {
    const side = index % 3;
    min[side] = Math.min(min[side], value);
    max[side] = Math.max(max[side], value);
  });
  boxes.set(faces, [min, max]);

  return [min, max];
}

/** Between the axis and a segment. */
function getDistance(start: Point3, end: Point3): number {
  const ratio = getNearestRatio(start, end);

  return Math.hypot(
    start[0] + ratio * (end[0] - start[0]),
    start[1] + ratio * (end[1] - start[1]),
  );
}

function getEdges([a, b, c]: Triangle['corners']): [Point3, Point3][] {
  return [
    [a, b],
    [b, c],
    [c, a],
  ];
}

/** Of the closest point to the axis, along a segment. */
function getNearestRatio(start: Point3, end: Point3): number {
  const x = end[0] - start[0];
  const y = end[1] - start[1];
  const ratio = -(start[0] * x + start[1] * y) / (x ** 2 + y ** 2 || 1);

  return Math.max(0, Math.min(ratio, 1));
}

/** Positive on one side of a line, negative on the other one. */
function getSide(start: Point3, end: Point3, x: number, y: number): number {
  return (
    (end[0] - start[0]) * (y - start[1]) - (end[1] - start[1]) * (x - start[0])
  );
}

/** Distance from the axis. */
function getSize([x, y]: Point3): number {
  return Math.hypot(x, y);
}

function interpolate(start: Point3, end: Point3, ratio: number): Point3 {
  return [
    start[0] + ratio * (end[0] - start[0]),
    start[1] + ratio * (end[1] - start[1]),
    start[2] + ratio * (end[2] - start[2]),
  ];
}

/** Whether an axis goes through a box, or close to it. */
function isAround(
  [min, max]: [Point3, Point3],
  { direction, origin, x }: Frame,
  distance: number,
): boolean {
  // The shadow of the box on the plane across the axis
  return [x, cross(direction, x)].every((side) => {
    const [low, high] = [Math.min, Math.max].map((choose) =>
      side.reduce(
        (sum, value, index) =>
          sum +
          choose(
            value * (min[index] - origin[index]),
            value * (max[index] - origin[index]),
          ),
        0,
      ),
    );
    return low < distance && high > -distance;
  });
}
