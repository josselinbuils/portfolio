import {
  type AnyShape,
  basicFaceExtrusion,
  cast,
  compoundShapes,
  type Face,
  getOC,
  makePolygon,
  revolution,
  type Shape3D,
  Vector,
} from 'replicad';

import {
  type CornerRef,
  type ExtrusionExtent,
  type ExtrusionStart,
  type FeatureOf,
  type Point3,
  type SeatRef,
} from '../../types/Feature';
import { type Plane } from '../../types/Model';
import {
  add,
  cross,
  dot,
  getDistanceAlong,
  getPlaneAxes,
  subtract,
} from '../../utils/plane';
import { resolveCorner, resolveSeat } from '../../utils/topologyRefs';
import { FeatureError } from './FeatureError';
import { getPart } from './measure';
import { meshShape } from './meshShape';
import { isValid } from './runBoolean';

/** Too small to be seen, but larger than the precision of the kernel. */
const AXIS_GAP = 1e-6;
/** How far an extrusion goes beyond the surface that cuts it. */
const MARGIN = 10;
const TOLERANCE = 1e-6;

/** What is extruded or revolved. */
export type Profile = { faces: Face[]; plane: Plane };

type Bodies = ReadonlyMap<string, Shape3D>;

type Stop = {
  /** 1 on the side that the normal points to, otherwise -1. */
  direction: number;
  /** Along the normal. */
  distance: number;
  /** Stops the extrusion before its distance. */
  surface?: Face;
};

/**
 * The normal is the one of the first profile, which all of them follow. The
 * reach is a distance that goes through every body.
 */
export function extrudeProfile(
  { faces, plane }: Profile,
  normal: Point3,
  feature: FeatureOf<'extrude'>,
  bodies: Bodies,
  reach: number,
): Shape3D {
  const { distance, isSymmetric, otherSide, start, throughAll } = feature;
  requireParallel(plane.normal, normal);

  const shift = start ? getShift(start, plane, normal, bodies) : 0;
  const farReach = reach + Math.abs(shift);
  const startFaces = faces.map((face) => moveFace(face, normal, shift));

  if (isSymmetric) {
    const half = throughAll ? farReach : distance / 2;

    return toShape(
      startFaces.map((face) => extrude(face, normal, -half, half)),
    );
  }
  const getSideStop = (extent: ExtrusionExtent, side: number) =>
    getStop(extent, side, startFaces, normal, bodies, farReach);
  const stop = getSideStop(feature, 1);
  const otherStop = otherSide
    ? getSideStop(otherSide, -stop.direction)
    : { direction: -stop.direction, distance: 0 };

  return toShape(
    startFaces.map((face) => {
      if (!otherStop.surface) {
        return extrudeTo(face, normal, otherStop.distance, stop);
      }
      return stop.surface
        ? extrudeTo(face, normal, 0, stop).fuse(
            extrudeTo(face, normal, 0, otherStop),
          )
        : extrudeTo(face, normal, stop.distance, otherStop);
    }),
  );
}

/** Two points of the axis of a round part of a body, or of a straight edge. */
export function getBodyAxis(ref: SeatRef, bodies: Bodies): [Point3, Point3] {
  const { mesh, part } = findPart(ref, bodies);
  const { axis, direction } = part;

  if (axis) {
    return [axis.center, add(axis.center, axis.direction)];
  }
  if (!direction) {
    throw new FeatureError(
      'Pick a straight edge, a round edge or a round face as the axis.',
    );
  }
  const { center } = mesh.edges[resolveSeat(ref, mesh)];

  return [center, add(center, direction)];
}

/**
 * Turns the profiles around an axis, once it is projected on the plane of the
 * first one. Only the axis of its own sketch has a direction that the user can
 * see, the profile turns the way it faces around the others.
 */
export function revolveProfiles(
  profiles: Profile[],
  { angle, isFlipped, isSymmetric }: FeatureOf<'revolve'>,
  axis: [Point3, Point3],
  isOwnAxis: boolean,
): Shape3D[] {
  const [{ faces, plane }] = profiles;
  const { normal } = plane;
  const [origin, end] = axis.map((point) =>
    add(point, normal, dot(subtract(plane.origin, point), normal)),
  );
  const direction = subtract(end, origin);

  if (Math.hypot(...direction) < TOLERANCE) {
    throw new FeatureError(
      'The axis must not go straight through the profile.',
    );
  }
  const movement = cross(
    direction,
    subtract(faces[0].center.toTuple(), origin),
  );
  const isReversed = !isOwnAxis && dot(movement, normal) < 0;
  const axisDirection = add(
    [0, 0, 0],
    direction,
    isReversed === Boolean(isFlipped) ? 1 : -1,
  );

  return profiles.map((profile) => {
    requireParallel(profile.plane.normal, normal);

    const solid = toShape(
      profile.faces.map((face) =>
        revolveFace(face, origin, axisDirection, angle),
      ),
    );

    return isSymmetric
      ? solid.rotate(-angle / 2, origin, axisDirection)
      : solid;
  });
}

/** Large enough to cut everything around its center. */
function createSquare(normal: Point3, center: Point3, size: number): Face {
  const { x, y } = getPlaneAxes({ normal });

  return makePolygon(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => add(add(center, x, a * size), y, b * size)),
  );
}

function extrude(
  face: Face,
  normal: Point3,
  from: number,
  to: number,
): Shape3D {
  if (Math.abs(to - from) < TOLERANCE) {
    throw new FeatureError('The extrusion stops where it starts.');
  }
  return basicFaceExtrusion(
    moveFace(face, normal, from),
    new Vector(add([0, 0, 0], normal, to - from)),
  );
}

function extrudeTo(
  face: Face,
  normal: Point3,
  from: number,
  { distance, surface }: Stop,
): Shape3D {
  if (!surface) {
    return extrude(face, normal, from, distance);
  }
  const solid = splitExtrusion(
    moveFace(face, normal, from),
    add([0, 0, 0], normal, distance - from),
    surface,
  );

  if (!solid) {
    throw new FeatureError(
      'The face where it stops must be in front of the whole profile.',
    );
  }
  return solid;
}

function findPart(ref: SeatRef, bodies: Bodies) {
  const { bodyId, kind } = ref;
  const body = bodies.get(bodyId);
  const mesh = body && meshShape(body);
  const index = mesh ? resolveSeat(ref, mesh) : -1;

  if (!mesh || index < 0) {
    throw new FeatureError(
      'A face or an edge it uses no longer exists. Edit it to pick another one.',
    );
  }
  return { mesh, part: getPart(bodies, { bodyId, index, kind })! };
}

/** Corners of the box around a shape. */
function getBoxCorners({ boundingBox }: AnyShape): Point3[] {
  const { bounds } = boundingBox;

  return bounds.flatMap(([x]) =>
    bounds.flatMap(([, y]) => bounds.map(([, , z]): Point3 => [x, y, z])),
  );
}

function getCorner(ref: CornerRef, bodies: Bodies): Point3 {
  const body = bodies.get(ref.bodyId);
  const point = body && resolveCorner(ref, meshShape(body));

  if (!point) {
    throw new FeatureError(
      'The corner it uses no longer exists. Edit it to pick another one.',
    );
  }
  return point;
}

/** How far from its profile an extrusion starts. */
function getShift(
  { face, from, offset }: ExtrusionStart,
  plane: Plane,
  normal: Point3,
  bodies: Bodies,
): number {
  if (from === 'profile' || !face) {
    return offset;
  }
  const { part } = findPart({ ...face, kind: 'face' }, bodies);
  const support = toPlane(part.shape as Face);
  requireParallel(
    support.normal,
    normal,
    'The face where it starts must be parallel to the profile.',
  );

  return getDistanceAlong(normal, plane.origin, support) + offset;
}

/** The side is the direction it goes by default. */
function getStop(
  { distance, end, throughAll }: ExtrusionExtent,
  side: number,
  faces: Face[],
  normal: Point3,
  bodies: Bodies,
  reach: number,
): Stop {
  if (!end?.ref) {
    const direction = side * (Math.sign(distance) || 1);

    return {
      direction,
      distance: throughAll ? direction * reach : side * distance,
    };
  }
  const { offset, ref } = end;
  const center = faces[0].center.toTuple();

  if (ref.kind === 'corner') {
    const support = { normal, origin: getCorner(ref, bodies) };
    const height = getDistanceAlong(normal, center, support);
    const direction = Math.sign(height) || side;

    return { direction, distance: height + direction * offset };
  }
  const surface = findPart(ref, bodies).part.shape as Face;

  if (surface.geomType !== 'PLANE') {
    if (offset !== 0) {
      throw new FeatureError('The offset needs a flat face or a corner.');
    }
    return getSurfaceStop(surface, faces[0], normal, side);
  }
  const support = toPlane(surface);
  const slope = dot(support.normal, normal);

  if (Math.abs(slope) < TOLERANCE) {
    throw new FeatureError('It never reaches the face where it should stop.');
  }
  const height = getDistanceAlong(normal, center, support);
  const direction = Math.sign(height) || side;
  // Away from the profile, whatever the side that the face looks at
  const target = {
    normal: support.normal,
    origin: add(
      support.origin,
      support.normal,
      direction * Math.sign(slope) * offset,
    ),
  };

  if (Math.hypot(...cross(support.normal, normal)) < TOLERANCE) {
    return { direction, distance: getDistanceAlong(normal, center, target) };
  }
  const corners = faces.flatMap(getBoxCorners);
  const targetCenter = add(
    center,
    normal,
    getDistanceAlong(normal, center, target),
  );
  const farthest = Math.max(
    ...corners.map(
      (point) => direction * getDistanceAlong(normal, point, target),
    ),
  );
  const size = Math.max(
    ...corners
      .map((point) => add(point, normal, direction * (farthest + MARGIN)))
      .concat(corners)
      .map((point) => Math.hypot(...subtract(point, targetCenter))),
  );

  return {
    direction,
    distance: direction * (farthest + MARGIN),
    surface: createSquare(target.normal, targetCenter, 2 * size),
  };
}

/** A curved face is looked for on both sides of the profile. */
function getSurfaceStop(
  surface: Face,
  profile: Face,
  normal: Point3,
  side: number,
): Stop {
  const center = profile.center.toTuple();
  const heights = getBoxCorners(surface).map((point) =>
    dot(subtract(point, center), normal),
  );
  const stop = [side, -side]
    .map((direction) => ({
      direction,
      distance:
        direction *
        (Math.max(...heights.map((height) => direction * height)) + MARGIN),
      surface,
    }))
    .find(
      ({ direction, distance }) =>
        direction * distance > MARGIN &&
        splitExtrusion(profile, add([0, 0, 0], normal, distance), surface),
    );

  if (!stop) {
    throw new FeatureError(
      'A curved face must be larger than the profile to stop it.',
    );
  }
  return stop;
}

function moveFace(face: Face, normal: Point3, distance: number): Face {
  return face.clone().translate(add([0, 0, 0], normal, distance));
}

function requireParallel(
  a: Point3,
  b: Point3,
  message = 'The sketches must be parallel to each other.',
): void {
  if (Math.hypot(...cross(a, b)) > TOLERANCE) {
    throw new FeatureError(message);
  }
}

function revolveFace(
  face: Face,
  origin: Point3,
  direction: Point3,
  angle: number,
): Shape3D {
  const [x, y, z] = cross(
    direction,
    cross(direction, subtract(face.center.toTuple(), origin)),
  );
  // The kernel fails on the arcs that touch the axis, unless it is a bit away
  const gap = AXIS_GAP / (Math.hypot(x, y, z) || 1);

  for (const start of [origin, add(origin, [x, y, z], gap)]) {
    try {
      const solid = revolution(face, start, direction, angle);

      if (isValid(solid)) {
        return solid;
      }
      solid.delete();
    } catch (error) {
      // The memory of the kernel is corrupted
      if (error instanceof WebAssembly.RuntimeError) {
        throw error;
      }
    }
  }
  throw new FeatureError(
    'The profile cannot turn around this axis, which must not go through it.',
  );
}

/**
 * Part of an extrusion from its profile to a surface. Undefined when the surface
 * does not separate its two ends.
 */
function splitExtrusion(
  profile: Face,
  direction: Point3,
  surface: Face,
): Shape3D | undefined {
  const {
    BRepAlgoAPI_Splitter,
    BRepPrimAPI_MakePrism,
    NCollection_List_TopoDS_Shape,
  } = getOC();
  const prism = new BRepPrimAPI_MakePrism(
    profile.wrapped,
    new Vector(direction).wrapped,
    false,
    true,
  );
  const targets = new NCollection_List_TopoDS_Shape();
  const tools = new NCollection_List_TopoDS_Shape();
  targets.Append(prism.Shape());
  tools.Append(surface.wrapped);

  const splitter = new BRepAlgoAPI_Splitter();
  splitter.SetNonDestructive(true);
  splitter.SetArguments(targets);
  splitter.SetTools(tools);
  splitter.Build();

  // An end that is cut itself is not on one side of the surface
  const [start, end] = [prism.FirstShape(), prism.LastShape()].map((face) => {
    const parts = splitter.Modified(face);

    if (parts.IsEmpty()) {
      return face;
    }
    return parts.Size() === 1 ? parts.First() : undefined;
  });
  const solid =
    start &&
    end &&
    cast(splitter.Shape()).solids.find(
      ({ faces }) =>
        faces.some(({ wrapped }) => wrapped.IsSame(start)) &&
        !faces.some(({ wrapped }) => wrapped.IsSame(end)),
    );
  [prism, targets, tools, splitter].forEach((item) => item.delete());

  return solid;
}

/** More precise than the mesh of a face. */
function toPlane(face: Face): Plane {
  return {
    normal: face.normalAt().toTuple(),
    origin: face.pointOnSurface(0.5, 0.5).toTuple(),
  };
}

function toShape(solids: Shape3D[]): Shape3D {
  return solids.length === 1 ? solids[0] : compoundShapes(solids).asShape3D();
}
