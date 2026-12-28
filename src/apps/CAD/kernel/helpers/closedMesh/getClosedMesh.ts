import type { TopoDS_Shape } from 'replicad-opencascadejs';

import {
  type AnyShape,
  cast,
  type Face,
  getOC,
  measureArea,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { cross, dot, subtract } from '../../../utils/plane';
import { explore } from '../explore';
import { getHashCode } from '../getHashCode';
import { getVolume } from '../getVolume';
import { getToleranceSteps, type MeshOptions } from '../meshFaces';
import { fillOutline } from './fillOutline';
import {
  getBoundary,
  getSides,
  reverse,
  type Segment,
  type Triangle,
} from './getBoundary';

export type ClosedMesh = {
  /** Closed, with the shape of the body. */
  isExact: boolean;
  points: Point3[];
  triangles: Triangle[];
};

/** Points that are the same once multiplied and rounded are a single one. */
const PRECISION = 1e5;

/** Mesh of a body whose faces share their points. */
export function getClosedMesh(
  shape: Shape3D,
  options: MeshOptions,
): ClosedMesh {
  let firstMesh: ClosedMesh | undefined;

  for (const step of getToleranceSteps(options)) {
    const mesh = getMesh(shape, step);

    if (mesh.isExact) {
      return mesh;
    }
    firstMesh ??= mesh;
  }
  return firstMesh!;
}

function createPoints(): {
  addPoints: (coordinates: number[]) => number[];
  points: Point3[];
} {
  const indices = new Map<string, number>();
  const points: Point3[] = [];

  return {
    addPoints: (coordinates) =>
      Array.from({ length: coordinates.length / 3 }, (_, index) => {
        const point = coordinates
          .slice(3 * index, 3 * index + 3)
          .map((value) => Math.round(value * PRECISION));
        const key = point.join();
        const pointIndex = indices.get(key) ?? points.length;

        if (pointIndex === points.length) {
          indices.set(key, pointIndex);
          points.push(point.map((value) => value / PRECISION) as Point3);
        }
        return pointIndex;
      }),
    points,
  };
}

function getArea(triangles: Triangle[], points: Point3[]): number {
  return triangles.reduce((sum, triangle) => {
    const [a, b, c] = triangle.map((index) => points[index]);
    return sum + Math.hypot(...cross(subtract(b, a), subtract(c, a))) / 2;
  }, 0);
}

function getMesh(shape: Shape3D, options: MeshOptions): ClosedMesh {
  const { faceGroups, triangles: indices, vertices } = shape.mesh(options);
  const { addPoints, points } = createPoints();
  const pointIndices = addPoints(vertices);
  const faces = new Map(
    faceGroups.map(({ count, faceId, start }) => [
      faceId,
      Array.from(
        { length: count / 3 },
        (_, index) =>
          [0, 1, 2].map(
            (corner) => pointIndices[indices[start + 3 * index + corner]],
          ) as Triangle,
      ).filter((triangle) => new Set(triangle).size === 3),
    ]),
  );
  let triangles = [...faces.values()].flat();
  let isExact = true;

  if (getBoundary(getSides(triangles)).length > 0) {
    for (const { face, outline } of getOutlines(shape, options, addPoints)) {
      const faceId = getHashCode(face);
      const border = getSides(faces.get(faceId) ?? []);

      // The kernel meshes some narrow faces outside of their outline
      if (getBoundary([...border, ...outline.map(reverse)]).length > 0) {
        const filling = fillOutline(outline, points);
        const perimeter = getPerimeter(outline, points);
        const error =
          getArea(filling, points) - measureArea(cast(face) as Face);
        isExact &&= Math.abs(error) <= perimeter * options.tolerance;
        faces.set(faceId, filling);
      }
    }
    triangles = [...faces.values()].flat();
    isExact &&= getBoundary(getSides(triangles)).length === 0;
  }
  const volumeError = getMeshVolume(triangles, points) - getVolume(shape);
  isExact &&=
    Math.abs(volumeError) <= getArea(triangles, points) * options.tolerance;

  return { isExact, points, triangles };
}

function getMeshVolume(triangles: Triangle[], points: Point3[]): number {
  return triangles.reduce((sum, triangle) => {
    const [a, b, c] = triangle.map((index) => points[index]);
    return sum + dot(a, cross(b, c)) / 6;
  }, 0);
}

/** The lines around each face, which is on their left. */
function getOutlines(
  shape: AnyShape,
  options: MeshOptions,
  addPoints: (coordinates: number[]) => number[],
): { face: TopoDS_Shape; outline: Segment[] }[] {
  const { TopAbs_Orientation } = getOC();
  const { edgeGroups, lines } = shape.meshEdges(options);
  const lineIndices = addPoints(lines);
  const segments = new Map(
    edgeGroups.map(({ count, edgeId, start }) => [
      edgeId,
      Array.from({ length: count / 2 }, (_, index): Segment => [
        lineIndices[start + 2 * index],
        lineIndices[start + 2 * index + 1],
      ]),
    ]),
  );
  const getSegments = (edge: TopoDS_Shape): Segment[] => {
    const edgeSegments = segments.get(getHashCode(edge)) ?? [];

    switch (edge.Orientation()) {
      case TopAbs_Orientation.TopAbs_FORWARD:
        return edgeSegments;
      case TopAbs_Orientation.TopAbs_REVERSED:
        return edgeSegments.map(reverse);
      default:
        return [];
    }
  };
  return [...explore(shape.wrapped, 'TopAbs_FACE')].map((face) => ({
    face,
    outline: getBoundary(
      [...explore(face, 'TopAbs_EDGE')].flatMap(getSegments),
    ),
  }));
}

function getPerimeter(outline: Segment[], points: Point3[]): number {
  return outline.reduce(
    (sum, [from, to]) =>
      sum + Math.hypot(...subtract(points[to], points[from])),
    0,
  );
}
