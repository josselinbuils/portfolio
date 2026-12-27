import {
  cast,
  type Edge,
  type Face,
  getOC,
  makeVertex,
  measureDistanceBetween,
  measureVolume,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../types/Feature';
import { dot, normalise, subtract } from '../../utils/plane';
import { deleteFaces } from './deleteFaces';
import { FeatureError } from './FeatureError';
import { findFilletFaces } from './findFilletFaces';
import { getDistanceTo, getEdgeSides } from './getEdgeSides';
import { findEdges, type Rounding } from './roundings';
import { roundStraightEdge } from './roundStraightEdge';
import { isValid } from './runBoolean';

/** How far a fillet goes along the edges it meets, compared with its radius. */
const MAX_CORNER = 3;
/** The rounded edges make faces shorter or longer, but not by much. */
const MAX_DIFFERENCE = 0.5;
/** Shorter edges come from sketches that do not line up. */
const MAX_GAP = 0.02;
/** Of the angle between two edges that go on almost straight. */
const MIN_COSINE = 0.9;
/** Where an edge is compared with another one. */
const POSITIONS = [0.1, 0.5, 0.9];
const TOLERANCE = 1e-4;

/** What the kernel made a body from. */
type Origin = { roundings: Rounding[]; sharpBody: Shape3D };

const ORIGINS = new WeakMap<Shape3D, Origin>();

/** Finds the edge that another one was a part of, before a fillet cut its ends. */
export function findLongerEdge(
  { edges }: Shape3D,
  part: Edge,
  growth: number,
): Edge | undefined {
  const vertices = POSITIONS.map((position) =>
    makeVertex(part.pointAt(position)),
  );
  const result = edges.find(
    (edge) =>
      edge.length > part.length - TOLERANCE &&
      edge.length < part.length + growth &&
      vertices.every(
        (vertex) => measureDistanceBetween(vertex, edge) < TOLERANCE,
      ),
  );
  vertices.forEach((vertex) => vertex.delete());

  return result;
}

/**
 * Rounds edges of a body. The kernel fails on some of the fillets that meet
 * others or that go over the next faces, so other ways are tried then.
 */
export function roundEdges(
  body: Shape3D,
  picked: Rounding,
  /** What the body already has. */
  others: Rounding[],
): Shape3D {
  const rounding = { ...picked, edges: getChain(body, picked) };
  const again = getOrigins(body).map(
    (origin, index, origins) => () =>
      roundAgain(rounding, origin, origins.slice(0, index).reverse()),
  );
  const together = () => roundTogether(body, rounding, others);
  const alone = () => round(body, [picked]);
  // The kernel fails on what goes on from a fillet alone, or even crashes
  const attempts = [
    ...(isGoingOn(rounding, others)
      ? [...again, together, alone]
      : [alone, ...again, together]),
    () => roundSlightlyLess(body, picked),
    () => roundOneByOne(body, rounding),
  ];
  let failure: unknown;

  for (const attempt of attempts) {
    try {
      const result = attempt();

      if (result) {
        return result;
      }
    } catch (error) {
      // The memory of the kernel is corrupted
      if (error instanceof WebAssembly.RuntimeError) {
        throw error;
      }
      failure ??= error;
    }
  }
  const gap = findGap(body, rounding);

  if (gap) {
    throw new FeatureError(
      `Two faces are out of line by ${gap.toFixed(4)} mm where the ${rounding.type} ends, and it cannot go over that. Align them first.`,
    );
  }
  if (isEndingOnCurve(body, rounding.edges)) {
    throw new FeatureError(
      `The ${rounding.type} cannot end on the rounded edges it meets. Try a smaller size, or round all of them together.`,
    );
  }
  throw failure;
}

/** Returns the length of the step too small to be seen that is in the way. */
function findGap(body: Shape3D, { edges, size }: Rounding): number | undefined {
  const ends = edges.flatMap(getEnds);
  const hashCodes = new Set(edges.map(({ hashCode }) => hashCode));

  return body.edges.find(
    (edge) =>
      edge.length < MAX_GAP &&
      edge.geomType === 'LINE' &&
      !hashCodes.has(edge.hashCode) &&
      getEnds(edge).some((point) =>
        ends.some((end) => Math.hypot(...subtract(end, point)) < 2 * size),
      ),
  )?.length;
}

/**
 * Finds the fillets that the edges touch, with the ones they go on to, and the
 * faces that these made.
 */
function findMetFillets(
  body: Shape3D,
  { bodyId, edges, size, type }: Rounding,
  others: Rounding[],
): { faces: Set<number>; fillets: Rounding[] } {
  const faces = new Set<number>();
  const hashCodes = new Set(edges.map(({ hashCode }) => hashCode));
  const ends = edges.flatMap(getEnds);
  const isAlong = (face: Face) =>
    face.edges.some(({ hashCode }) => hashCodes.has(hashCode));
  const isTouching = (face: Face) =>
    ends.some((end) => getDistanceTo(face, end) < TOLERANCE);
  const fillets = others
    .filter(
      (other) =>
        type === 'fillet' && other.type === type && other.bodyId === bodyId,
    )
    .flatMap((other): Rounding[] => {
      const facesByEdge = findFilletFaces(body, other.edges, other.size);

      return groupEdges(other.edges).flatMap((group) => {
        const groupFaces = group.flatMap((index) => facesByEdge[index]);

        const isMet =
          groupFaces.some((face) => isAlong(face) || isTouching(face)) ||
          group.some((index) =>
            edges.some((edge) => haveCommonEnd(edge, other.edges[index])),
          );

        // Several features know a same fillet, and its faces may have been deleted
        if (
          !isMet ||
          // Only fillets of the same radius make a ball where they meet
          (other.size !== size && groupFaces.some(isAlong)) ||
          group.some((index) => facesByEdge[index].length === 0) ||
          groupFaces.some(({ hashCode }) => faces.has(hashCode))
        ) {
          return [];
        }
        groupFaces.forEach(({ hashCode }) => faces.add(hashCode));

        return [{ ...other, edges: group.map((index) => other.edges[index]) }];
      });
    });

  return { faces, fillets };
}

/**
 * Finds edges on the body as it was before the fillets that they meet. Returns
 * undefined when they do not meet any, or when it would not give the same.
 */
function findSharpEdges(
  sharpBody: Shape3D,
  { edges, size, type }: Rounding,
  fillets: Rounding[],
): Edge[] | undefined {
  if ([type, ...fillets.map((fillet) => fillet.type)].includes('chamfer')) {
    return;
  }
  const growth =
    2 * MAX_CORNER * Math.max(...fillets.map((fillet) => fillet.size));
  const sharpEdges = edges.map((edge) =>
    findLongerEdge(sharpBody, edge, growth),
  );
  const found = sharpEdges.filter((edge) => edge !== undefined);
  const met = fillets.filter((fillet) =>
    fillet.edges.some((edge) =>
      found.some((other) => haveCommonEnd(edge, other)),
    ),
  );
  // The other edges are the corner between fillets, a ball when they are equal
  const isCornerRound = met.every((fillet) => fillet.size === size);
  const areCornersMet = groupEdges(edges).every((group) =>
    group.some((index) => sharpEdges[index] !== undefined),
  );

  return met.length > 0 &&
    (found.length === edges.length || (isCornerRound && areCornersMet))
    ? found
    : undefined;
}

/** The kernel follows the edges that are tangent to the ones to round. */
function getChain(body: Shape3D, { edges, size, type }: Rounding): Edge[] {
  const oc = getOC();
  const builder =
    type === 'fillet'
      ? new oc.BRepFilletAPI_MakeFillet(
          body.wrapped,
          oc.ChFi3d_FilletShape.ChFi3d_Rational,
        )
      : new oc.BRepFilletAPI_MakeChamfer(body.wrapped);
  edges.forEach((edge) => builder.Add(size, edge.wrapped));
  const hashCodes = new Set(
    Array.from({ length: builder.NbContours() }, (_, contour) =>
      Array.from(
        { length: builder.NbEdges(contour + 1) },
        (__, index) =>
          (cast(builder.Edge(contour + 1, index + 1)) as Edge).hashCode,
      ),
    ).flat(),
  );
  builder.delete();

  return body.edges.filter(({ hashCode }) => hashCodes.has(hashCode));
}

/** Volume that rounding an edge adds to the body, about. */
function getChange(
  body: Shape3D,
  edge: Edge,
  { size, type }: Pick<Rounding, 'size' | 'type'>,
): number {
  const { directions, isConvex } = getEdgeSides(body, edge) ?? {};

  if (!directions) {
    return 0;
  }
  const angle = Math.acos(Math.max(-1, Math.min(dot(...directions), 1)));
  const area =
    type === 'fillet'
      ? size ** 2 * (1 / Math.tan(angle / 2) - (Math.PI - angle) / 2)
      : (size ** 2 * Math.sin(angle)) / 2;

  return area * edge.length * (isConvex ? -1 : 1);
}

function getEnds({ endPoint, startPoint }: Edge): Point3[] {
  return [startPoint.toTuple(), endPoint.toTuple()];
}

/** What came before a body, from the last fillets to the first ones. */
function getOrigins(body: Shape3D): Origin[] {
  const origin = ORIGINS.get(body);

  return origin ? [origin, ...getOrigins(origin.sharpBody)] : [];
}

/** Groups the indices of the edges that have common ends. */
function groupEdges(edges: Edge[]): number[][] {
  return edges.reduce<number[][]>((groups, edge, index) => {
    const isLinked = (group: number[]) =>
      group.some((other) => haveCommonEnd(edges[other], edge));

    return [
      ...groups.filter((group) => !isLinked(group)),
      [...groups.filter(isLinked).flat(), index],
    ];
  }, []);
}

function haveCommonEnd(a: Edge, b: Edge): boolean {
  return getEnds(a).some((end) =>
    getEnds(b).some((point) => isSame(end, point)),
  );
}

/** Whether all the edges were found. */
function haveSameCounts(found: Rounding[], expected: Rounding[]): boolean {
  return found.every(
    ({ edges }, index) => edges.length === expected[index].edges.length,
  );
}

/** Whether an edge ends on what a fillet made. */
function isEndingOnCurve({ faces }: Shape3D, edges: Edge[]): boolean {
  const ends = edges.flatMap(getEnds);

  return faces.some(
    (face) =>
      face.geomType !== 'PLANE' &&
      ends.some((end) => getDistanceTo(face, end) < TOLERANCE),
  );
}

/** Whether an edge goes on almost straight from one that is already rounded. */
function isGoingOn({ bodyId, edges, type }: Rounding, others: Rounding[]) {
  const isStraight = ({ geomType }: Edge) => geomType === 'LINE';
  const getDirection = (edge: Edge) => {
    const [start, end] = getEnds(edge);
    return normalise(subtract(end, start));
  };
  const met = others
    .filter(
      (other) =>
        type === 'fillet' && other.type === type && other.bodyId === bodyId,
    )
    .flatMap((other) => other.edges.filter(isStraight));

  return edges
    .filter(isStraight)
    .some((edge) =>
      met.some(
        (other) =>
          haveCommonEnd(edge, other) &&
          Math.abs(dot(getDirection(edge), getDirection(other))) > MIN_COSINE,
      ),
    );
}

/** Whether the volume has changed as it should, more or less. */
function isPlausible(
  body: Shape3D,
  result: Shape3D,
  roundings: Rounding[],
): boolean {
  const changes = roundings.flatMap((rounding) =>
    getChain(body, rounding).map((edge) => getChange(body, edge, rounding)),
  );
  const [total, range] = changes.reduce(
    ([sum, absoluteSum], change) => [
      sum + change,
      absoluteSum + Math.abs(change),
    ],
    [0, 0],
  );
  return (
    Math.abs(measureVolume(result) - measureVolume(body) - total) <
    MAX_DIFFERENCE * range
  );
}

function isSame(a: Point3, b: Point3): boolean {
  return Math.hypot(...subtract(a, b)) < TOLERANCE;
}

/** Rounds all the edges with the kernel. */
function round(body: Shape3D, roundings: Rounding[]): Shape3D {
  const [{ type }] = roundings;
  const sizes = new Map(
    roundings.flatMap(({ edges, size }) =>
      edges.map(({ hashCode }) => [hashCode, size]),
    ),
  );
  const result = body[type](({ hashCode }) => sizes.get(hashCode) ?? null);

  if (!isValid(result)) {
    result.delete();
    // Explained like any other failure of the kernel
    throw new Error('The result is not a valid solid.');
  }
  ORIGINS.set(result, { roundings, sharpBody: body });

  return result;
}

/**
 * Goes back to before the fillets that the edges meet, to round all of them at
 * once, then does again the ones that came after.
 */
function roundAgain(
  rounding: Rounding,
  { roundings, sharpBody }: Origin,
  nextOrigins: Origin[],
): Shape3D | undefined {
  const edges = findSharpEdges(sharpBody, rounding, roundings);

  return (
    edges &&
    nextOrigins.reduce<Shape3D | undefined>(
      (body, next) => {
        const nextRoundings = next.roundings.map((item) => ({
          ...item,
          edges: body ? findEdges(body, item.edges) : [],
        }));

        return body && haveSameCounts(nextRoundings, next.roundings)
          ? round(body, nextRoundings)
          : undefined;
      },
      roundPlausibly(sharpBody, [{ ...rounding, edges }, ...roundings]),
    )
  );
}

function roundOneByOne(body: Shape3D, rounding: Rounding): Shape3D | undefined {
  const { edges } = rounding;

  return edges.reduce<Shape3D | undefined>((result, original) => {
    const edge = result && findEdges(result, [original]).at(0);

    if (!result || !edge) {
      return;
    }
    const wedged = roundStraightEdge(result, edge, rounding);

    if (wedged && isValid(wedged)) {
      return wedged;
    }
    const alone = { ...rounding, edges: [edge] };

    // Otherwise the kernel has already failed on the same edges
    return getChain(result, alone).length < edges.length
      ? round(result, [alone])
      : undefined;
  }, body);
}

/** Returns undefined when the volume does not change as it should. */
function roundPlausibly(
  body: Shape3D,
  roundings: Rounding[],
): Shape3D | undefined {
  const result = round(body, roundings);

  if (isPlausible(body, result, roundings)) {
    return result;
  }
  result.delete();
}

/**
 * Two fillets that use up the whole face between them make it disappear, which
 * the kernel cannot do. What is left of it is far too thin to be seen.
 */
function roundSlightlyLess(
  body: Shape3D,
  rounding: Rounding,
): Shape3D | undefined {
  const smaller = { ...rounding, size: rounding.size - TOLERANCE };

  return smaller.size > 0 ? roundPlausibly(body, [smaller]) : undefined;
}

/** Sharpens again the edges that others meet, to round all of them at once. */
function roundTogether(
  body: Shape3D,
  rounding: Rounding,
  others: Rounding[],
): Shape3D | undefined {
  const { faces, fillets } = findMetFillets(body, rounding, others);

  if (faces.size === 0) {
    return;
  }
  const sharpBody = deleteFaces(body, faces);
  const sharpFillets = fillets.map((fillet) => ({
    ...fillet,
    edges: findEdges(sharpBody, fillet.edges),
  }));
  const edges = findSharpEdges(sharpBody, rounding, sharpFillets);

  return edges &&
    haveSameCounts(sharpFillets, fillets) &&
    isPlausible(sharpBody, body, sharpFillets)
    ? roundPlausibly(sharpBody, [{ ...rounding, edges }, ...sharpFillets])
    : undefined;
}
