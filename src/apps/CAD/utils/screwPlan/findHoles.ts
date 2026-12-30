import { type Point3 } from '../../types/Feature';
import { type BodyMesh } from '../../types/Model';
import { add, cross, dot, subtract } from '../plane';
import { findCylinder } from '../threads';

export type Axis = { direction: Point3; origin: Point3 };

/** Its axis goes from its open end to the other one, or down. */
export type RoundHole = Axis & {
  /** All the round faces that it is made of. */
  faces: number[];
  isEndOpen: boolean;
  isStartOpen: boolean;
  /** Its radius is then the one of the bottom of the groove. */
  isThreaded: boolean;
  length: number;
  radius: number;
};

/** Between two holes of a same screw. */
const AXIS_TOLERANCE = 0.1;
/** Between the top of a thread and the bottom of its groove. */
const MIN_THREAD_RATIO = 0.75;
const TOLERANCE = 0.01;

/** The faces are the same ones as long as the shape is. */
const allHoles = new WeakMap<BodyMesh['faces'], RoundHole[]>();

/** All the round holes of a body, each one with a single radius. */
export function findHoles(mesh: BodyMesh): RoundHole[] {
  const knownHoles = allHoles.get(mesh.faces);

  if (knownHoles) {
    return knownHoles;
  }
  const holes = mesh.faces
    .reduce<RoundHole[]>((others, { normal }, index) => {
      const cylinder =
        !normal && isHollow(mesh, index)
          ? findCylinder(mesh, index, false)
          : undefined;

      if (!cylinder?.isInside) {
        return others;
      }
      const { direction, end, length, origin, radius, start } = cylinder;
      const hole = {
        direction,
        faces: [index],
        isEndOpen: end.isOpen,
        isStartOpen: start.isOpen,
        isThreaded: false,
        length,
        origin,
        radius,
      };
      const parts = others.filter((other) => isSameHole(hole, other));

      return [
        ...others.filter((other) => !parts.includes(other)),
        parts.reduce(joinHoles, hole),
      ];
    }, [])
    .map(orient);
  allHoles.set(mesh.faces, holes);

  return holes;
}

/** Where a hole starts and ends along an axis, or undefined when it has another one. */
export function getHoleRange(
  { direction, length, origin }: RoundHole,
  axis: Axis,
): [number, number] | undefined {
  const cosine = dot(direction, axis.direction);
  const gap = subtract(origin, axis.origin);

  if (
    1 - Math.abs(cosine) > 1e-5 ||
    Math.hypot(...cross(gap, axis.direction)) > AXIS_TOLERANCE
  ) {
    return;
  }
  const start = dot(gap, axis.direction);
  const end = start + length * Math.sign(cosine);

  return start < end ? [start, end] : [end, start];
}

/** False for most of the faces that are not holes, which takes less time than looking for a cylinder. */
function isHollow(
  { faces, normals, triangles, vertices }: BodyMesh,
  faceIndex: number,
): boolean {
  const { count, start } = faces[faceIndex];
  const read = (values: Float32Array, position: number): Point3 => {
    const index = 3 * triangles[start + position];
    return [values[index], values[index + 1], values[index + 2]];
  };
  const middle = Math.floor(count / 2);

  return (
    count > 0 &&
    dot(
      subtract(read(vertices, middle), read(vertices, 0)),
      subtract(read(normals, middle), read(normals, 0)),
    ) <= 0
  );
}

/** Some files split the holes, and a thread makes many faces with two radii. */
function isSameHole(hole: RoundHole, other: RoundHole): boolean {
  const range = getHoleRange(other, hole);

  if (!range) {
    return false;
  }
  const overlap = Math.min(range[1], hole.length) - Math.max(range[0], 0);
  const [small, large] = [hole.radius, other.radius].sort((a, b) => a - b);

  return large - small < TOLERANCE
    ? overlap > -TOLERANCE
    : overlap > TOLERANCE && small / large > MIN_THREAD_RATIO;
}

function joinHoles(hole: RoundHole, other: RoundHole): RoundHole {
  const [start, end] = getHoleRange(other, hole)!;
  const isReversed = dot(hole.direction, other.direction) < 0;
  const [isStartOpen, isEndOpen] = isReversed
    ? [other.isEndOpen, other.isStartOpen]
    : [other.isStartOpen, other.isEndOpen];
  const low = Math.min(start, 0);

  return {
    direction: hole.direction,
    faces: [...hole.faces, ...other.faces],
    isEndOpen:
      (hole.isEndOpen && hole.length > end - TOLERANCE) ||
      (isEndOpen && end > hole.length - TOLERANCE),
    isStartOpen:
      (hole.isStartOpen && start > -TOLERANCE) ||
      (isStartOpen && start < TOLERANCE),
    isThreaded:
      hole.isThreaded ||
      other.isThreaded ||
      Math.abs(hole.radius - other.radius) > TOLERANCE,
    length: Math.max(end, hole.length) - low,
    origin: add(hole.origin, hole.direction, low),
    radius: Math.max(hole.radius, other.radius),
  };
}

function orient(hole: RoundHole): RoundHole {
  const { direction, isEndOpen, isStartOpen, length, origin } = hole;
  const main = direction.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));

  return (isStartOpen === isEndOpen ? main > 0 : isEndOpen)
    ? {
        ...hole,
        direction: subtract([0, 0, 0], direction),
        isEndOpen: isStartOpen,
        isStartOpen: isEndOpen,
        origin: add(origin, direction, length),
      }
    : hole;
}
