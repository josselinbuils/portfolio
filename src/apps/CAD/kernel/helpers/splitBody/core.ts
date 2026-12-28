import {
  assembleWire,
  cast,
  type Edge,
  type Face,
  getOC,
  makeFace,
  makePolygon,
  measureArea,
  measureDistanceBetween,
  type Shape3D,
  type Wire,
} from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { add, cross, dot, normalise, subtract } from '../../../utils/plane';
import { getJoints, mergeGroups, MIN_ANGLE } from '../hollowBody/getJoints';
import { meshShape } from '../meshShape';
import { combineShapes } from '../runBoolean';
import { extrude, getHeight, MARGIN } from './blocks';
import { getOutlinePoints, type OutlinePoint } from './measureWalls';
import { getDistance, isOutside } from './rays';
import { type SliceLine, sliceMesh } from './sliceMesh';

/** How far a corner of the outline is from the lip, compared with its sides. */
const MAX_CORNER = 1.5;
/** Of a slice, for round faces. */
const MAX_MESH_ERROR = 0.1;
const MAX_OFFSET_ERROR = 1e-4;
/** Of the outline, unless the lip stops where the walls are thin. */
const MIN_FOLLOWED = 0.9;

/** What is inside of an outline of the body, along the lip. */
export type Core = {
  base: Face;
  /** The edges of the base that are around the body, in one piece or more. */
  chains: Edge[][];
  /** Whether the whole outline is around the body. */
  isClosed: boolean;
  /** The other edges of the base: the lip goes up to them. */
  openEdges: Edge[];
  points: OutlinePoint[];
  solid: Shape3D;
};

export function createCore(
  solid: Shape3D,
  plane: Plane,
  slice: SliceLine[],
): Core {
  const { faces } = solid;
  const joints = getJoints(faces);
  const ends = faces.filter(
    (face) =>
      face.geomType === 'PLANE' &&
      Math.abs(dot(face.normalAt().toTuple(), plane.normal)) > 1 - MIN_ANGLE,
  );
  const [base] = ends.sort((a, b) => getHeight(a, plane) - getHeight(b, plane));
  const sides = faces.filter((face) => !ends.includes(face));
  const mesh = meshShape(solid);
  const getLines = ({ hashCode }: Face): SliceLine[] =>
    mesh.faces
      .filter((face) => face.hashCode === hashCode)
      .flatMap(({ count, start }) =>
        sliceMesh(
          { ...mesh, triangles: mesh.triangles.subarray(start, start + count) },
          plane,
          0,
        ),
      );
  const isAround = (face: Face) => {
    const points = getOutlinePoints(getLines(face));
    const outerPoints = points.filter(({ normal, point }) =>
      isOutside(slice, point, normal),
    );
    return outerPoints.length > points.length / 2;
  };
  // The box would touch the lip if its edge stopped in a hollow corner
  const outerFaces = mergeGroups(
    sides,
    joints
      .filter(
        ({ sides: [side, otherSide] }) =>
          dot(side.inward, otherSide.normal) > -MIN_ANGLE,
      )
      .map((joint) => joint.faces),
  )
    .filter((group) => group.some(isAround))
    .flat();
  const outline = sides.flatMap((face) =>
    getLines(face).map((line) => ({
      ...line,
      isOuter: outerFaces.includes(face),
    })),
  );
  const getBaseEdges = (items: Face[]) =>
    joints
      .filter(
        (joint) =>
          joint.faces.includes(base) &&
          joint.faces.some((face) => items.includes(face)),
      )
      .map(({ edges }) => edges[0]);
  const chains = mergeGroups(
    outerFaces,
    joints
      .map((joint) => joint.faces)
      .filter((both) => both.every((face) => outerFaces.includes(face))),
  ).map(getBaseEdges);

  return {
    base,
    chains,
    isClosed: outerFaces.length === sides.length,
    openEdges: getBaseEdges(sides.filter((face) => !outerFaces.includes(face))),
    points: getOutlinePoints(
      outline.filter(({ isOuter }) => isOuter),
      outline,
    ),
    solid,
  };
}

/**
 * Leaves some distance to what is around the body, and to the other sides if
 * needed, between two heights.
 */
export function shrinkCore(
  core: Core,
  distances: [number, number],
  plane: Plane,
  heights: [number, number],
): Shape3D[] {
  const [distance] = distances;
  const edges = core.chains.flat().map((edge) => [edge]);
  /** From each point of the outline to the lip, or what is left to it. */
  const measure = (solids: Shape3D[]) => {
    const lines = solids.flatMap((solid) =>
      sliceMesh(meshShape(solid), plane, 0),
    );
    return core.points.map(({ point }) => getDistance(lines, point));
  };
  const isRight = (gaps: number[]) =>
    gaps.every((gap) => gap > distance - MAX_MESH_ERROR);

  // Neater in the corners, but the kernel may fail or forget a part
  const solids = cutBands(core, distances, plane, heights);

  if (solids) {
    const gaps = measure(solids);
    const followed = gaps.filter((gap) => gap < MAX_CORNER * distance);

    if (isRight(gaps) && followed.length > MIN_FOLLOWED * gaps.length) {
      return solids;
    }
  }
  const otherSolids = cutBands(
    { ...core, chains: edges, isClosed: false },
    distances,
    plane,
    heights,
  );

  if (!otherSolids || !isRight(measure(otherSolids))) {
    throw new Error('This outline could not be followed.');
  }
  return otherSolids;
}

/** Finds what is around some edges that follow each other. */
function createBand(
  edges: Edge[],
  distance: number,
  plane: Plane,
): Face[] | undefined {
  const [edge] = edges;

  if (edges.length > 1 || edge.geomType !== 'LINE') {
    return offsetWire(assembleWire(edges), distance);
  }
  // Nothing tells the kernel the plane of a single line
  const [start, end] = [edge.startPoint, edge.endPoint].map((point) =>
    point.toTuple(),
  );
  const along = normalise(subtract(end, start));
  const across = cross(plane.normal, along);
  const corners: [Point3, number, number][] = [
    [start, -1, -1],
    [end, 1, -1],
    [end, 1, 1],
    [start, -1, 1],
  ];

  return [
    makePolygon(
      corners.map(([point, x, y]) =>
        add(add(point, along, x * distance), across, y * distance),
      ),
    ),
  ];
}

/** Undefined when the kernel fails. */
function cutBands(
  { base, chains, isClosed, openEdges }: Core,
  [distance, openDistance]: [number, number],
  plane: Plane,
  [from, to]: [number, number],
): Shape3D[] | undefined {
  if (isClosed) {
    return offsetWire(base.clone().outerWire(), distance)
      ?.filter((face) => measureArea(face) < measureArea(base))
      .map((face) => extrude(face, plane, from, to));
  }
  const bands = [
    ...chains.map((edges) => createBand(edges, distance, plane)),
    ...(openDistance > 0
      ? openEdges.map((edge) => createBand([edge], openDistance, plane))
      : []),
  ];

  if (bands.every((band) => band !== undefined)) {
    return combineShapes(
      extrude(base, plane, from, to),
      bands
        .flat()
        .map((band) => extrude(band, plane, from - MARGIN, to + MARGIN)),
      'cut',
      { simplify: false },
    ).solids;
  }
}

/**
 * Finds what is at a distance from a closed wire, on both sides, or goes around
 * an open one.
 */
function offsetWire(wire: Wire, distance: number): Face[] | undefined {
  const { BRepOffsetAPI_MakeOffset, GeomAbs_JoinType } = getOC();
  const offsets = wire.isClosed ? [-distance, distance] : [distance];
  const wires = offsets.flatMap((offset) => {
    const builder = new BRepOffsetAPI_MakeOffset();
    builder.Init(GeomAbs_JoinType.GeomAbs_Arc, false);
    builder.AddWire(wire.wrapped);

    try {
      builder.Perform(offset, 0);
      const shape = builder.Shape();
      return shape.IsNull() ? [] : cast(shape).wires;
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) {
        throw error;
      }
      return [];
    } finally {
      builder.delete();
    }
  });
  const isRight = wires.every(
    (item) =>
      Math.abs(measureDistanceBetween(item, wire) - distance) <
      MAX_OFFSET_ERROR,
  );
  return wires.length > 0 && isRight
    ? wires.map((item) => makeFace(item))
    : undefined;
}
