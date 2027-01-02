import {
  type Box3,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ExtrudeGeometry,
  MathUtils,
  Matrix4,
  Path,
  Shape,
  Vector3,
} from 'three';
import {
  mergeGeometries,
  mergeVertices,
} from 'three/addons/utils/BufferGeometryUtils.js';

import { type Part, simplify } from '../createParts';
import { type MaterialName } from '../materials';
import { type Field, type Point } from '../rider/fields';
import { polygonise } from '../rider/polygonise';

/** On the face of something that the driver looks at: to the right, and up. */
export type Spot = [right: number, up: number];

const HALF_TURN = Math.PI;

export function createCircle(radius: number, count: number): Spot[] {
  return Array.from({ length: count }, (_, index): Spot => {
    const angle = (index / count) * 2 * HALF_TURN;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
}

/** A smooth line through points. */
export function createCurve(
  points: Point[],
  count: number,
  isClosed = false,
): Point[] {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    isClosed,
  );
  curve.arcLengthDivisions = 20 * points.length;
  const places = curve.getSpacedPoints(count).map((point) => point.toArray());

  return isClosed ? places.slice(0, -1) : places;
}

export function createHole(corners: Spot[], radius: number | number[]): Path {
  const path = new Path();
  trace(path, corners, radius);

  return path;
}

/** With round corners, in the order of the points. */
export function createOutline(
  corners: Spot[],
  radius: number | number[] = 0,
  holes: Path[] = [],
): Shape {
  const shape = new Shape();
  trace(shape, corners, radius);
  shape.holes.push(...holes);

  return shape;
}

/** Shapes in millimetres, of the same color: to the left of the driver, up, and to the nose. */
export function createPart(
  material: MaterialName,
  color: string,
  ...shapes: BufferGeometry[]
): Part {
  const geometry = mergeGeometries(
    shapes.map(({ attributes: { normal, position }, index }) =>
      new BufferGeometry()
        .setAttribute('normal', normal)
        .setAttribute('position', position)
        .setIndex(index),
    ),
  );
  const { count } = geometry.attributes.position;
  const { b, g, r } = new Color(color);
  const colors = new Float32Array(4 * count);

  for (let index = 0; index < colors.length; index += 4) {
    colors.set([r, g, b, 1], index);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 4));
  // The stitches are too small
  const shape = material === 'stitch' ? geometry : simplify(geometry, 0.05, 1);

  return { geometry: shape.scale(0.001, 0.001, 0.001), material };
}

/** A flat shape that faces the driver, with its back at 0 and round edges. */
export function createPlate(
  outline: Shape,
  depth: number,
  edge = Math.min(1, depth / 3),
  curveSegments = 5,
  bevelSegments = 2,
): BufferGeometry {
  return finish(
    new ExtrudeGeometry(outline, {
      bevelOffset: -edge,
      bevelSegments,
      bevelSize: edge,
      bevelThickness: edge,
      curveSegments,
      depth: depth - 2 * edge,
    }).translate(0, 0, edge),
  );
}

/** The distance to a closed outline, negative inside it. */
export function createProfile(
  points: Spot[],
): (first: number, second: number) => number {
  return (first, second) => {
    let distance = Infinity;
    let isInside = false;

    for (let index = 0; index < points.length; index++) {
      const [startX, startY] = points[index];
      const [endX, endY] = points[(index + 1) % points.length];
      const [edgeX, edgeY] = [endX - startX, endY - startY];
      const [x, y] = [first - startX, second - startY];
      const ratio = MathUtils.clamp(
        (x * edgeX + y * edgeY) / (edgeX * edgeX + edgeY * edgeY),
        0,
        1,
      );
      distance = Math.min(
        distance,
        (x - ratio * edgeX) ** 2 + (y - ratio * edgeY) ** 2,
      );
      if (startY > second !== endY > second && x < (edgeX * y) / edgeY) {
        isInside = !isInside;
      }
    }
    return Math.sqrt(distance) * (isInside ? -1 : 1);
  };
}

export function createRectangle(
  width: number,
  height: number,
  [right, up]: Spot = [0, 0],
): Spot[] {
  const [halfWidth, halfHeight] = [width / 2, height / 2];

  return [
    [right - halfWidth, up - halfHeight],
    [right + halfWidth, up - halfHeight],
    [right + halfWidth, up + halfHeight],
    [right - halfWidth, up + halfHeight],
  ];
}

/** Around an axis that goes to the driver, from points at a distance of it. */
export function createRing(
  profile: [radius: number, out: number][],
  segments = 64,
): BufferGeometry {
  return createSurface(
    Array.from({ length: segments }, (_, index) => {
      const angle = (index / segments) * 2 * HALF_TURN;
      return profile.map(([radius, out]): Point => [
        radius * Math.cos(angle),
        radius * Math.sin(angle),
        out,
      ]);
    }),
    { isRound: true },
  );
}

/** The same outline as points, for what follows a line or goes around an axis. */
export function createSection(outline: Shape, divisions: number): Spot[] {
  return outline
    .getPoints(divisions)
    .slice(0, -1)
    .map(({ x, y }): Spot => [x, y]);
}

/** The surface of a field in millimetres, up to an error. */
export function createSolid(
  field: Field,
  box: Box3,
  { cell = 3, error = 0.15 } = {},
): BufferGeometry {
  return simplify(polygonise(field, box, cell), error, 1.2);
}

/** Small roofs along a line, that follow each other on a surface. */
export function createStitches(
  line: Point[],
  getNormal: (point: Vector3) => Vector3,
  { gap = 1.3, length = 3.6, slant = 0, width = 1 } = {},
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    line.map((point) => new Vector3(...point)),
  );
  curve.arcLengthDivisions = 20 * line.length;

  const count = Math.floor(curve.getLength() / (length + gap));
  const indices: number[] = [];
  const positions: number[] = [];

  for (let index = 0; index < count; index++) {
    const at = curve.getPointAt((index + 0.5) / count);
    const normal = getNormal(at).normalize();
    const along = curve.getTangentAt((index + 0.5) / count);
    along.addScaledVector(normal, -along.dot(normal)).normalize();
    along.applyAxisAngle(normal, slant);
    const side = new Vector3().crossVectors(normal, along);
    const start = positions.length / 3;
    const add = (ahead: number, aside: number, above: number) =>
      positions.push(
        ...new Vector3()
          .copy(at)
          .addScaledVector(along, (ahead * length) / 2)
          .addScaledVector(side, (aside * width) / 2)
          .addScaledVector(normal, above * width),
      );

    add(-1, -1, -0.2);
    add(-1, 1, -0.2);
    add(1, 1, -0.2);
    add(1, -1, -0.2);
    add(-0.7, 0, 0.45);
    add(0.7, 0, 0.45);
    indices.push(
      ...[1, 2, 5, 1, 5, 4, 3, 0, 4, 3, 4, 5].map((vertex) => start + vertex),
    );
  }
  const geometry = new BufferGeometry()
    .setAttribute(
      'position',
      new BufferAttribute(new Float32Array(positions), 3),
    )
    .setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

/** From rows of points, each of the same length. */
export function createSurface(
  rows: Point[][],
  { isRound = false, isTube = false } = {},
): BufferGeometry {
  const { length } = rows;
  const width = rows[0].length;
  const indices: number[] = [];

  for (let row = 0; row < (isRound ? length : length - 1); row++) {
    for (let column = 0; column < (isTube ? width : width - 1); column++) {
      const [a, b] = [column, (column + 1) % width].map(
        (place) => row * width + place,
      );
      const [c, d] = [column, (column + 1) % width].map(
        (place) => ((row + 1) % length) * width + place,
      );
      indices.push(a, c, b, b, c, d);
    }
  }
  return finish(
    new BufferGeometry()
      .setAttribute(
        'position',
        new BufferAttribute(new Float32Array(rows.flat(2)), 3),
      )
      .setIndex(indices),
  );
}

/** Moves a section along a path. Its first axis is the most to the side of `up`, its second one follows `up`. */
export function createSweep(
  path: Point[],
  section: Spot[],
  {
    getSize = () => 1,
    isClosed = false,
    isOpen = false,
    up = [0, 1, 0] as Point,
  }: {
    getSize?: (ratio: number) => number;
    /** The path comes back to its start. */
    isClosed?: boolean;
    /** The section is a line, not a loop. */
    isOpen?: boolean;
    up?: Point;
  } = {},
): BufferGeometry {
  const points = path.map((point) => new Vector3(...point));
  const { length } = points;
  const rows = points.map((point, index) => {
    const before = isClosed ? (index + length - 1) % length : index - 1;
    const after = isClosed ? (index + 1) % length : index + 1;
    const along = new Vector3()
      .subVectors(
        points[Math.min(after, length - 1)],
        points[Math.max(before, 0)],
      )
      .normalize();
    const side = new Vector3(...up).cross(along).normalize();
    const top = new Vector3().crossVectors(along, side);
    const size = getSize(index / (length - 1));

    return section.map(([right, high]) =>
      new Vector3()
        .copy(point)
        .addScaledVector(side, right * size)
        .addScaledVector(top, high * size)
        .toArray(),
    );
  });
  const surface = createSurface(rows, { isRound: isClosed, isTube: !isOpen });

  return isClosed || isOpen
    ? surface
    : mergeGeometries([
        surface,
        ...[rows[0], rows.at(-1)!.toReversed()].map(createCap),
      ]);
}

export function createTube(
  path: Point[],
  radius: number,
  { isClosed = false, segments = 8, up = [0, 1, 0] as Point } = {},
): BufferGeometry {
  return createSweep(path, createCircle(radius, segments), { isClosed, up });
}

/** The same shape on the other side of the car. */
export function createTwin(shape: BufferGeometry): BufferGeometry {
  const twin = shape.clone().scale(-1, 1, 1);
  const indices = Array.from(twin.index!.array);

  for (let index = 0; index < indices.length; index += 3) {
    [indices[index], indices[index + 1]] = [indices[index + 1], indices[index]];
  }
  return twin.setIndex(indices);
}

/** Turns what faces the driver, then puts it somewhere: it leans backwards, and looks to the left, in degrees. */
export function getFacing(at: Point, lean = 0, turn = 0): Matrix4 {
  return new Matrix4()
    .makeTranslation(...at)
    .multiply(new Matrix4().makeRotationY(HALF_TURN + MathUtils.degToRad(turn)))
    .multiply(new Matrix4().makeRotationX(-MathUtils.degToRad(lean)));
}

/** Puts a flat shape on a surface, its top towards `up` as much as it can. */
export function getPlacement(
  at: Vector3,
  normal: Vector3,
  up = new Vector3(0, 1, 0),
): Matrix4 {
  const out = normal.clone().normalize();
  const right = new Vector3().crossVectors(up, out).normalize();

  return new Matrix4()
    .makeBasis(right, new Vector3().crossVectors(out, right), out)
    .setPosition(at);
}

/** In front of a place. */
export function lift(place: Matrix4, distance: number): Matrix4 {
  return place.clone().multiply(new Matrix4().makeTranslation(0, 0, distance));
}

/** One part for each material, and for each picture. */
export function mergeParts(parts: Part[]): Part[] {
  const groups = Map.groupBy(
    parts,
    ({ material, picture }) => picture ?? material,
  );
  return [...groups.values()].map((group) => ({
    ...group[0],
    geometry: mergeGeometries(group.map(({ geometry }) => geometry)),
  }));
}

/** With the same ones on the other side of the car. */
export function withTwins(...shapes: BufferGeometry[]): BufferGeometry[] {
  return shapes.flatMap((shape) => [shape, createTwin(shape)]);
}

function createCap(loop: Point[]): BufferGeometry {
  const center = loop
    .reduce((sum, point) => sum.add(new Vector3(...point)), new Vector3())
    .divideScalar(loop.length);
  const indices = loop.flatMap((_, index) => [
    index,
    (index + 1) % loop.length,
    loop.length,
  ]);
  return finish(
    new BufferGeometry()
      .setAttribute(
        'position',
        new BufferAttribute(
          new Float32Array([...loop.flat(), ...center.toArray()]),
          3,
        ),
      )
      .setIndex(indices),
  );
}

/** The large faces decide of the normals: the round edges between them catch the light. */
function finish(geometry: BufferGeometry): BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');

  const welded = mergeVertices(geometry, 0.001);
  welded.computeVertexNormals();

  return welded;
}

function trace(path: Path, corners: Spot[], radius: number | number[]): void {
  const { length } = corners;

  corners.forEach((corner, index) => {
    const before = corners[(index + length - 1) % length];
    const after = corners[(index + 1) % length];
    const size = Array.isArray(radius) ? radius[index] : radius;
    const towards = ([right, up]: Spot): Spot => {
      const distance = Math.hypot(right - corner[0], up - corner[1]);
      const ratio = Math.min(size / distance, 0.5);
      return [
        corner[0] + (right - corner[0]) * ratio,
        corner[1] + (up - corner[1]) * ratio,
      ];
    };

    if (index === 0) {
      path.moveTo(...towards(before));
    } else {
      path.lineTo(...towards(before));
    }
    if (size > 0) {
      path.quadraticCurveTo(...corner, ...towards(after));
    }
  });
  path.closePath();
}
