import { type FeatureOf, type Point3 } from '../types/Feature';
import { type Body, type BodyMesh } from '../types/Model';
import { type BodySelection, type Selection } from '../types/Selection';
import { add, cross, dot, normalise, subtract } from './plane';
import { createSeatRef, resolveSeat } from './topologyRefs';

/** Round part that a thread is made on. */
export type Cylinder = {
  /** From the start to the end. */
  direction: Point3;
  end: CylinderEnd;
  /** Whether it is a hole. */
  isInside: boolean;
  length: number;
  /** Center of its start. */
  origin: Point3;
  radius: number;
  start: CylinderEnd;
};

/** The other part can come from an open end. */
type CylinderEnd = {
  /** How far what makes this end narrower goes, like a chamfer. */
  chamfer: number;
  isOpen: boolean;
};

type MeshPoint = { normal: Point3; point: Point3 };

/** Ratios to the pitch: the sides are at 45 degrees, and the tops are flat. */
const DEPTH_RATIO = 0.375;
const WIDTH_RATIO = 0.875;
/** Pitch by diameter of the metric screws: ISO 261. */
const PITCHES = new Map([
  [2, 0.4],
  [2.5, 0.45],
  [3, 0.5],
  [3.5, 0.6],
  [4, 0.7],
  [5, 0.8],
  [6, 1],
  [7, 1],
  [8, 1.25],
  [10, 1.5],
  [12, 1.75],
  [14, 2],
  [16, 2],
  [18, 2.5],
  [20, 2.5],
  [22, 2.5],
  [24, 3],
  [27, 3],
  [30, 3.5],
  [33, 3.5],
  [36, 4],
  [39, 4],
  [42, 4.5],
  [45, 4.5],
  [48, 5],
  [52, 5],
  [56, 5.5],
  [60, 5.5],
  [64, 6],
]);
/** The jars and their caps turn less than large screws. */
const PITCH_MAX = 3;
const PLAY_MAX = 0.4;
const TOLERANCE = 1e-3;

/** Undefined unless a face is a part of a cylinder. It starts from its open end, or from the top. */
export function findCylinder(
  mesh: BodyMesh,
  faceIndex: number,
  isFlipped: boolean,
): Cylinder | undefined {
  const points = getMeshPoints(mesh, faceIndex);
  const first = points.at(0);

  if (!first) {
    return;
  }
  const last = points.reduce((best, item) =>
    Math.abs(dot(item.normal, first.normal)) <
    Math.abs(dot(best.normal, first.normal))
      ? item
      : best,
  );
  const axis = cross(first.normal, last.normal);

  if (Math.hypot(...axis) < 0.1) {
    return;
  }
  const main = axis.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  const upwards = normalise(main > 0 ? axis : subtract([0, 0, 0], axis));
  const gap = subtract(last.normal, first.normal);
  // Negative in a hole, where the normals go to the axis
  const radius = dot(subtract(last.point, first.point), gap) / dot(gap, gap);
  const center = add(first.point, first.normal, -radius);
  const getHeight = (point: Point3) => dot(subtract(point, center), upwards);
  const isOnCylinder = ({ normal, point }: MeshPoint) => {
    const middle = add(center, upwards, getHeight(point));

    return (
      Math.abs(dot(normal, upwards)) < TOLERANCE &&
      Math.hypot(...subtract(point, add(middle, normal, radius))) <
        TOLERANCE * (1 + Math.abs(radius))
    );
  };
  // Some files split the cylinders in two faces
  const isAround = () =>
    goesAround(points, upwards) ||
    goesAround(
      [...points, ...getPointsNextTo(mesh, faceIndex).filter(isOnCylinder)],
      upwards,
    );
  if (!points.every(isOnCylinder) || !isAround()) {
    return;
  }
  const heights = points.map(({ point }) => getHeight(point));
  const low = heights.reduce((a, b) => Math.min(a, b));
  const high = heights.reduce((a, b) => Math.max(a, b));
  const getEnd = (height: number, direction: Point3) => {
    const origin = add(center, upwards, height);
    return {
      direction,
      origin,
      ...findOpening(mesh, faceIndex, origin, direction),
    };
  };
  const [top, bottom] = [
    getEnd(high, upwards),
    getEnd(low, subtract([0, 0, 0], upwards)),
  ];
  const isFromBottom = (bottom.isOpen && !top.isOpen) !== isFlipped;
  const [start, end] = isFromBottom ? [bottom, top] : [top, bottom];

  return {
    direction: end.direction,
    end,
    isInside: radius < 0,
    length: high - low,
    origin: start.origin,
    radius: Math.abs(radius),
    start,
  };
}

/** The face of a cylinder or of a round hole, which can also be picked by its round edges. */
export function findRoundFace(
  item: Selection | { kind: 'plane' | 'point' } | undefined,
  bodies: Body[],
): (BodySelection & { kind: 'face' }) | undefined {
  if (item?.kind !== 'edge' && item?.kind !== 'face') {
    return;
  }
  const { bodyId, index, kind } = item;
  const body = bodies.find(({ id }) => id === bodyId);
  const faceIndex = body?.faces.findIndex(
    ({ edges }, position) =>
      (kind === 'face' ? position === index : edges.includes(index)) &&
      findCylinder(body, position, false),
  );
  return faceIndex !== undefined && faceIndex >= 0
    ? { bodyId, index: faceIndex, kind: 'face' }
    : undefined;
}

export function getPitch(diameter: number): number {
  const usualPitch = PITCHES.get(round(diameter, 0.01));

  return (
    usualPitch ??
    Math.min(
      [...PITCHES].findLast(([other]) => other < diameter)?.[1] ??
        Math.min(...PITCHES.values()),
      PITCH_MAX,
    )
  );
}

/** Undefined once there is no cylinder any more where the thread is. */
export function getThreadCylinder(
  { isFlipped, on }: Pick<FeatureOf<'thread'>, 'isFlipped' | 'on'>,
  mesh: BodyMesh | undefined,
): Cylinder | undefined {
  const index = on && mesh ? resolveSeat(on, mesh) : -1;

  return index < 0 ? undefined : findCylinder(mesh!, index, isFlipped);
}

/** Depth of the groove of a screw or of the ridge of a nut, and its largest width. */
export function getThreadSizes(pitch: number): {
  depth: number;
  width: number;
} {
  return { depth: DEPTH_RATIO * pitch, width: WIDTH_RATIO * pitch };
}

/** Makes the thread on what is picked, with the usual sizes for its diameter. */
export function placeThread(
  thread: FeatureOf<'thread'>,
  item: Selection,
  bodies: Body[],
): FeatureOf<'thread'> | undefined {
  const face = findRoundFace(item, bodies);
  const on = face && createSeatRef(face, bodies);
  const cylinder = getThreadCylinder(
    { isFlipped: false, on },
    bodies.find(({ id }) => id === face?.bodyId),
  );
  if (!cylinder) {
    return;
  }
  const { length, radius } = cylinder;
  const pitch = getPitch(2 * radius);

  return {
    ...thread,
    isFlipped: false,
    length: round(length, 0.01),
    on,
    pitch,
    play: Math.min(round(0.3 * pitch, 0.05), PLAY_MAX),
  };
}

/** Tells whether an end is open, from the faces that are around it. */
function findOpening(
  mesh: BodyMesh,
  faceIndex: number,
  origin: Point3,
  outwards: Point3,
): CylinderEnd {
  const getHeight = (point: Point3) => dot(subtract(point, origin), outwards);
  const edges = mesh.faces[faceIndex].edges.filter(
    (edge) => Math.abs(getHeight(mesh.edges[edge].center)) < TOLERANCE,
  );
  const points = getPointsNextTo(mesh, faceIndex, edges);
  const slope = points.reduce(
    (sum, { normal }) => sum + dot(normal, outwards) / points.length,
    0,
  );
  const isOpen = slope > TOLERANCE;

  return {
    chamfer: isOpen
      ? points.reduce((sum, { point }) => Math.max(sum, getHeight(point)), 0)
      : 0,
    isOpen,
  };
}

function getMeshPoints(
  { faces, normals, triangles, vertices }: BodyMesh,
  faceIndex: number,
): MeshPoint[] {
  const { count, start } = faces[faceIndex];
  const indices = new Set(triangles.subarray(start, start + count));
  const read = (values: Float32Array, index: number) =>
    [...values.subarray(3 * index, 3 * index + 3)] as Point3;

  return [...indices].map((index) => ({
    normal: read(normals, index),
    point: read(vertices, index),
  }));
}

/** Points of the other faces that have one of these edges. */
function getPointsNextTo(
  mesh: BodyMesh,
  faceIndex: number,
  edges = mesh.faces[faceIndex].edges,
): MeshPoint[] {
  return mesh.faces.flatMap((face, index) =>
    index !== faceIndex && face.edges.some((edge) => edges.includes(edge))
      ? getMeshPoints(mesh, index)
      : [],
  );
}

/** Leaves out the rounded edges, which are only a part of a cylinder. */
function goesAround(points: MeshPoint[], axis: Point3): boolean {
  const x = points[0].normal;
  const y = cross(axis, x);
  const angles = points
    .map(({ normal }) => Math.atan2(dot(normal, y), dot(normal, x)))
    .sort((a, b) => a - b);

  return angles.every(
    (angle, index) =>
      (angles.at(index + 1) ?? angles[0] + 2 * Math.PI) - angle < Math.PI / 2,
  );
}

function round(value: number, step: number): number {
  return Number((Math.round(value / step) * step).toFixed(2));
}
