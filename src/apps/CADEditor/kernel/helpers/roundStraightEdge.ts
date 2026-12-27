import {
  assembleWire,
  basicFaceExtrusion,
  drawRectangle,
  type Edge,
  type Face,
  Plane as KernelPlane,
  makeFace,
  makeLine,
  makeThreePointArc,
  measureDistanceBetween,
  measureVolume,
  type Shape3D,
  type SketchInterface,
  Vector,
} from 'replicad';

import { type Point3 } from '../../types/Feature';
import { type Plane } from '../../types/Model';
import { add, dot, normalise, subtract } from '../../utils/plane';
import { getCylinder } from './getCylinder';
import { getDistanceTo, getEdgeSides } from './getEdgeSides';
import { type Rounding } from './roundings';
import { combineShapes, runBoolean } from './runBoolean';

/** Part of an end that may be against nothing when the rest is against the body. */
const MAX_LEFTOVER = 1e-2;
/** The same where the edge meets another fillet at a slight angle. */
const MAX_STEP = 0.3;
/** Of the angle between two fillets that meet. */
const MIN_COSINE = 0.9;
/** Where what is rounded has to touch the faces beside the edge. */
const POSITIONS = [0.02, 0.25, 0.5, 0.75, 0.98];
const PROBE = 1e-2;
const TOLERANCE = 1e-4;

type Corner = NonNullable<ReturnType<typeof getEdgeSides>> & {
  /** Planes that the edge stops on, with a normal that points out of it. */
  ends: [Plane, Plane];
};

type Size = Pick<Rounding, 'size' | 'type'>;

/**
 * Rounds the straight edge between two flat faces by adding or removing what is
 * between them and the new face, for when the kernel fails to do it: it does as
 * soon as the new face ends across the edges of another one. Returns undefined
 * when it does not fit.
 */
export function roundStraightEdge(
  body: Shape3D,
  edge: Edge,
  rounding: Size,
): Shape3D | undefined {
  const corner = getCorner(body, edge);

  if (!corner || !isFitting(corner, rounding)) {
    return;
  }
  const ends = corner.ends.map((_, index) =>
    getEnd(body, corner, index, rounding),
  );

  if (!ends.every((end) => end !== undefined)) {
    return;
  }
  const { isConvex } = corner;
  const tool = createTool(
    { ...corner, ends: ends as [Plane, Plane] },
    rounding,
  );
  // What is beyond the ends is only removed where there is something
  const part = isConvex
    ? combineShapes(body, tool, 'intersect', { simplify: false })
    : tool;
  // Going on through the rest of the body would not be a rounding
  const isLimited = ends.every(
    (end, index) =>
      end === corner.ends[index] ||
      measureDistanceBetween(
        part,
        createFace(
          end,
          4 * Math.max(rounding.size, getWidth(corner, rounding)),
        ),
      ) > TOLERANCE,
  );
  const isSingle = part.solids.length === 1;
  const volume = measureVolume(part);

  if (!isLimited || !isSingle) {
    return;
  }
  const result = runBoolean(body, tool, isConvex ? 'cut' : 'join');
  const change = Math.abs(measureVolume(result) - measureVolume(body));

  // Otherwise something else is in the way
  if (Math.abs(change - volume) > 1e-3 * volume) {
    result.delete();
    return;
  }
  return result;
}

/** A square that is centered on the origin of a plane. */
function createFace({ normal, origin }: Plane, size: number): Face {
  const sketch = drawRectangle(size, size).sketchOnPlane(
    new KernelPlane(origin, null, normal),
  );
  return (sketch as SketchInterface).face();
}

/** What is between the faces beside the edge and the new one. */
function createTool(corner: Corner, rounding: Size): Shape3D {
  const { directions, ends } = corner;
  const { size, type } = rounding;
  const width = getWidth(corner, rounding);
  const start = ends[0].origin;
  const vector = subtract(ends[1].origin, start);
  const direction = normalise(vector);
  const [a, b] = directions.map((side) => add(start, side, width));
  const middle = normalise(add(directions[0], directions[1]));
  const angle = Math.acos(dot(...directions));
  const section = makeFace(
    assembleWire([
      makeLine(start, a),
      type === 'fillet'
        ? makeThreePointArc(
            a,
            add(start, middle, size / Math.sin(angle / 2) - size),
            b,
          )
        : makeLine(a, b),
      makeLine(b, start),
    ]),
  );
  // Long enough for the ends that are not square
  const margin =
    size +
    Math.max(
      ...ends.flatMap(({ normal }) =>
        directions.map((side) =>
          Math.abs((width * dot(side, normal)) / dot(direction, normal)),
        ),
      ),
    );
  const length = Math.hypot(...vector) + 2 * margin;
  const prism = basicFaceExtrusion(
    section.translate(add([0, 0, 0], direction, -margin)),
    new Vector(direction).multiply(length),
  );
  const boxSize = 4 * (length + width);

  return ends.reduce<Shape3D>(
    (tool, { normal, origin }) =>
      tool.cut(
        drawRectangle(boxSize, boxSize)
          .sketchOnPlane(new KernelPlane(origin, null, normal))
          .extrude(boxSize)
          .asShape3D(),
        { simplify: false },
      ),
    prism,
  );
}

function flip({ normal, origin }: Plane): Plane {
  return { normal: add([0, 0, 0], normal, -1), origin };
}

/** Returns undefined when the edge, its faces or its ends are not simple. */
function getCorner(body: Shape3D, edge: Edge): Corner | undefined {
  const sides = getEdgeSides(body, edge);

  if (
    !sides ||
    edge.geomType !== 'LINE' ||
    sides.faces.some(({ geomType }) => geomType !== 'PLANE') ||
    Math.abs(dot(...sides.directions)) > 1 - 1e-6
  ) {
    return;
  }
  const beside = new Set(sides.faces.map(({ hashCode }) => hashCode));
  const otherFaces = body.faces.filter(({ hashCode }) => !beside.has(hashCode));
  const points = [edge.startPoint, edge.endPoint].map((point) =>
    point.toTuple(),
  );
  const direction = normalise(subtract(points[1], points[0]));
  const ends = points.map((point, index) => {
    const planes = otherFaces
      .filter(({ edges }) =>
        edges.some(({ endPoint, startPoint }) =>
          [startPoint, endPoint].some(
            (end) => Math.hypot(...subtract(end.toTuple(), point)) < TOLERANCE,
          ),
        ),
      )
      .map((face): Plane | undefined => {
        const normal = face.normalAt().toTuple();
        const facing = dot(normal, direction) * (index === 0 ? -1 : 1);

        return face.geomType === 'PLANE' && Math.abs(facing) > PROBE
          ? { normal: add([0, 0, 0], normal, Math.sign(facing)), origin: point }
          : undefined;
      });
    const [plane] = planes;

    return planes.every(
      (other) => other && plane && dot(other.normal, plane.normal) > 1 - 1e-9,
    )
      ? plane
      : undefined;
  });

  return ends.every((plane) => plane !== undefined)
    ? { ...sides, ends: ends as [Plane, Plane] }
    : undefined;
}

/**
 * Beyond an end, there is usually either nothing or only the body. Otherwise the
 * new face goes on until it is out of the body. Returns undefined when neither
 * is possible.
 */
function getEnd(
  body: Shape3D,
  corner: Corner,
  index: number,
  rounding: Size,
): Plane | undefined {
  const { ends, isConvex } = corner;
  const end = ends[index];
  const direction = normalise(subtract(end.origin, ends[1 - index].origin));
  const move = (distance: number) => ({
    ...end,
    origin: add(end.origin, direction, distance),
  });
  const next = move(PROBE * rounding.size);
  const slab = createTool(
    { ...corner, ends: index === 0 ? [next, flip(end)] : [flip(end), next] },
    rounding,
  );
  const common = combineShapes(body, slab, 'intersect', { simplify: false });
  const share = measureVolume(common) / measureVolume(slab);
  const leftover = Math.min(share, 1 - share);
  common.delete();
  slab.delete();

  if (
    leftover < MAX_LEFTOVER ||
    (leftover < MAX_STEP &&
      isMeetingFillet(body, end.origin, direction, rounding))
  ) {
    return end;
  }
  return isConvex ? move(rounding.size) : undefined;
}

/** Distance from the edge to the new face, on the ones beside. */
function getWidth({ directions }: Corner, { size, type }: Size): number {
  return type === 'fillet'
    ? size / Math.tan(Math.acos(dot(...directions)) / 2)
    : size;
}

/** Whether the new face ends on the ones beside the edge. */
function isFitting(corner: Corner, rounding: Size): boolean {
  const { directions, ends, faces } = corner;
  const direction = normalise(subtract(ends[1].origin, ends[0].origin));

  return directions.every((side, index) => {
    const start = add(ends[0].origin, side, getWidth(corner, rounding));
    const [from, to] = ends.map((end) => project(start, direction, end));
    const vector = subtract(to, from);

    return (
      dot(vector, direction) > 0 &&
      POSITIONS.every(
        (position) =>
          getDistanceTo(faces[index], add(from, vector, position)) < TOLERANCE,
      )
    );
  });
}

/** Whether a fillet of the same radius goes on almost straight from there. */
function isMeetingFillet(
  { faces }: Shape3D,
  point: Point3,
  direction: Point3,
  { size, type }: Size,
): boolean {
  return (
    type === 'fillet' &&
    faces.some((face) => {
      const cylinder = getCylinder(face);

      return (
        cylinder !== undefined &&
        Math.abs(cylinder.radius - size) < TOLERANCE &&
        Math.abs(dot(cylinder.direction, direction)) > MIN_COSINE &&
        getDistanceTo(face, point) < size
      );
    })
  );
}

/** Where a line crosses a plane. */
function project(
  point: Point3,
  direction: Point3,
  { normal, origin }: Plane,
): Point3 {
  return add(
    point,
    direction,
    dot(subtract(origin, point), normal) / dot(direction, normal),
  );
}
