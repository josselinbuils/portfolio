import { makeVertex, measureDistanceBetween, type Shape3D } from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { FeatureError } from '../FeatureError';
import { meshFaces } from '../meshFaces';
import { meshShape } from '../meshShape';
import { combineShapes, isValid, runBoolean } from '../runBoolean';
import { createDistanceField } from './createDistanceField';
import { createWalls } from './createWalls';
import { findWalls } from './findWalls';
import { isInMesh } from './isInMesh';

/** How many walls are removed at once: the kernel is much slower with more of them. */
const BATCH_SIZE = 10;
/** Points of the inside of the walls whose distance to the outside is checked. */
const CHECKED_POINTS = 400;
/** The kernel takes several seconds, or fails, beyond. */
const MAX_WALLS = 75;
const MESH_OPTIONS = { angularTolerance: 0.3, tolerance: 0.1 };
/** Of the points that are surely between the walls, compared with the thickness. */
const MIN_DEPTH = 1.1;
/** Of the thickness, as the meshes are a bit inside the round faces. */
const TOLERANCE = 0.03;

/**
 * Finds what is between the walls of a body. There is no wall along the open
 * faces, given by their hash codes. The offsets of the kernel give wrong results
 * on many bodies, so the walls are made one by one and then checked.
 */
export function findInside(
  body: Shape3D,
  openFaces: Set<number>,
  thickness: number,
): Shape3D[] {
  const mesh = meshShape(body);
  const [getDistance, getOpenDistance] = [false, true].map((isOpen) =>
    createDistanceField(
      mesh,
      mesh.faces.filter(({ hashCode }) => openFaces.has(hashCode) === isOpen),
    ),
  );
  const isInside = (point: Point3) =>
    getDistance(point, thickness * (1 - TOLERANCE)) > 0;
  const walls = findWalls(
    mesh,
    mesh.faces.filter(({ hashCode }) => !openFaces.has(hashCode)),
    thickness,
    isInside,
    // Only the open faces do not stop a point
    (point) =>
      getDistance(point, thickness * MIN_DEPTH) > 0 && isInMesh(point, mesh),
  );
  const innerPoints = walls
    .map(({ innerPoint }) => innerPoint)
    .filter((point) => point !== undefined);

  if (innerPoints.length === 0) {
    throw new FeatureError(
      'The body is too thin for these walls. Try a smaller thickness.',
    );
  }
  // The walls stop at the open faces
  const isRightPlace = (point: Point3) =>
    isInside(point) || getOpenDistance(point, 0) < thickness * (1 + TOLERANCE);

  const allFaces = new Set(mesh.faces.map(({ hashCode }) => hashCode));
  // The first ones are faster, but do not always work
  const attempts = [
    { faces: new Set(walls.map(({ hashCode }) => hashCode)), isGrouped: true },
    { faces: allFaces, isGrouped: true },
    { faces: allFaces, isGrouped: false },
  ];

  for (const attempt of attempts) {
    const tools = createWalls(body, {
      ...attempt,
      isInside,
      openFaces,
      thickness,
    });

    if (tools.length > MAX_WALLS) {
      throw new FeatureError(
        'This body has too many details for its walls to be made. Do it in an earlier step.',
      );
    }
    const spaces = removeWalls(body, tools, innerPoints);

    if (spaces?.flatMap(getMeshPoints).every(isRightPlace)) {
      return spaces;
    }
  }
  throw new Error('The walls could not be made.');
}

/** Empties a body, but walls along its faces, except the open ones. */
export function hollowBody(
  body: Shape3D,
  openFaces: Set<number>,
  thickness: number,
): Shape3D {
  const result = runBoolean(
    body,
    findInside(body, openFaces, thickness),
    'cut',
  );

  if (!isValid(result)) {
    throw new Error('The hollow body is not valid.');
  }
  if (result.solids.length > body.solids.length) {
    throw new FeatureError(
      'A part of the body would no longer be held. Leave other faces open.',
    );
  }
  return result;
}

/** Finds the solid that each point is in, or returns undefined for lack of one. */
function findSpaces(
  solids: Shape3D[],
  points: Point3[],
): Shape3D[] | undefined {
  const spaces = new Set<Shape3D>();

  for (const point of points) {
    const space = [...spaces, ...solids].find((solid) =>
      isInSolid(point, solid),
    );

    if (!space) {
      return;
    }
    spaces.add(space);
  }
  return [...spaces];
}

function getMeshPoints(solid: Shape3D): Point3[] {
  const { vertices } = meshFaces(solid, MESH_OPTIONS).mesh;
  const count = vertices.length / 3;
  const step = Math.ceil(count / CHECKED_POINTS);

  return Array.from(
    { length: Math.floor(count / step) },
    (_, index) =>
      vertices.slice(3 * step * index, 3 * step * index + 3) as Point3,
  );
}

function isInSolid(point: Point3, solid: Shape3D): boolean {
  const vertex = makeVertex(point);
  const distance = measureDistanceBetween(vertex, solid);
  vertex.delete();

  return distance < 1e-6;
}

/** Leaves out what remains where the walls do not leave any space. */
function removeWalls(
  body: Shape3D,
  walls: Shape3D[],
  innerPoints: Point3[],
): Shape3D[] | undefined {
  try {
    let rest = body;

    for (let index = 0; index < walls.length; index += BATCH_SIZE) {
      rest = combineShapes(
        rest,
        walls.slice(index, index + BATCH_SIZE),
        'cut',
        { simplify: false },
      );
    }
    return findSpaces(rest.solids, innerPoints);
  } catch (error) {
    if (error instanceof WebAssembly.RuntimeError) {
      throw error;
    }
  }
}
