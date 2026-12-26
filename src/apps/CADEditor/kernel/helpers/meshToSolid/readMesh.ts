import { Vector3 } from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

import { FeatureError } from '../FeatureError';

/**
 * Half-edge `h` goes from corner `h` to the next one of its triangle, which is
 * `floor(h / 3)`.
 */
export type Mesh = {
  /** Three indices of points per triangle, counterclockwise from the outside. */
  corners: number[];
  points: Vector3[];
  /** Largest error of a coordinate, according to the digits that the file has. */
  rounding: number;
  /** Half-edge on the other side of each one, -1 when the surface is open. */
  twins: number[];
};

export function getCorners(
  { corners, points }: Mesh,
  triangle: number,
): Vector3[] {
  return [0, 1, 2].map((corner) => points[corners[triangle * 3 + corner]]);
}

/** Normal vector whose length is twice the area of the triangle. */
export function getCross(mesh: Mesh, triangle: number): Vector3 {
  const [a, b, c] = getCorners(mesh, triangle);
  return b.clone().sub(a).cross(c.clone().sub(a));
}

export function getNextHalfEdge(halfEdge: number): number {
  return halfEdge % 3 === 2 ? halfEdge - 2 : halfEdge + 1;
}

/** Reads an STL file, or the coordinates of three points per triangle. */
export function readMesh(data: ArrayBuffer | Float32Array): Mesh {
  const array = data instanceof Float32Array ? data : readCoordinates(data);
  const rounding = getRounding(array);
  const indices = new Map<string, number>();
  const corners: number[] = [];
  const points: Vector3[] = [];

  for (let offset = 0; offset < array.length; offset += 9) {
    const triangle = [offset, offset + 3, offset + 6].map((start) => {
      const point = new Vector3().fromArray(array, start);
      const key = point
        .toArray()
        .map((value) => Math.round(value / (2 * rounding)))
        .join();
      const index = indices.get(key) ?? points.length;

      if (index === points.length) {
        indices.set(key, index);
        points.push(point);
      }
      return index;
    });

    if (new Set(triangle).size === 3) {
      corners.push(...triangle);
    }
  }
  return { corners, points, rounding, twins: findTwins(corners, points) };
}

function findTwins(corners: number[], points: Vector3[]): number[] {
  const getEnd = (halfEdge: number) => corners[getNextHalfEdge(halfEdge)];
  const halfEdges = Map.groupBy(
    corners.keys(),
    (halfEdge) => corners[halfEdge] * points.length + getEnd(halfEdge),
  );
  const twins = corners.map(() => -1);

  for (const [halfEdge, start] of corners.entries()) {
    const candidates = (
      halfEdges.get(getEnd(halfEdge) * points.length + start) ?? []
    ).filter((candidate) => twins[candidate] < 0);

    if (twins[halfEdge] < 0 && candidates.length > 0) {
      const twin =
        candidates.length === 1
          ? candidates[0]
          : findClosest(halfEdge, candidates);
      twins[halfEdge] = twin;
      twins[twin] = halfEdge;
    }
  }
  return twins;

  /** Bodies touch along this edge: the first triangle through the material. */
  function findClosest(halfEdge: number, candidates: number[]): number {
    const start = points[corners[halfEdge]];
    const edge = points[getEnd(halfEdge)].clone().sub(start).normalize();
    const getDirection = (index: number) =>
      points[corners[getNextHalfEdge(getNextHalfEdge(index))]]
        .clone()
        .sub(start)
        .projectOnPlane(edge)
        .normalize();
    const inside = getDirection(halfEdge);
    const normal = edge.clone().cross(inside);
    const getAngle = (candidate: number) => {
      const direction = getDirection(candidate);
      const angle = Math.atan2(-direction.dot(normal), direction.dot(inside));

      // Two bodies share a face when there is nothing between the triangles
      return angle > 1e-6 ? angle : angle + 2 * Math.PI;
    };
    return candidates.reduce((best, candidate) =>
      getAngle(candidate) < getAngle(best) ? candidate : best,
    );
  }
}

function getRounding(coordinates: Float32Array): number {
  const max = coordinates.reduce(
    (result, value) => Math.max(result, Math.abs(value)),
    0,
  );
  const integerDigits = Math.floor(Math.log10(max)) + 1;
  const digits = [5, 6, 7].find((count) =>
    coordinates.every((value) =>
      [
        value.toPrecision(count),
        value.toFixed(Math.max(0, count - integerDigits)),
      ].some((text) => Math.fround(Number(text)) === value),
    ),
  );
  return digits === undefined
    ? max * 2 ** -24
    : 10 ** (integerDigits - digits) / 2;
}

function readCoordinates(buffer: ArrayBuffer): Float32Array {
  try {
    const { array } = new STLLoader().parse(buffer).getAttribute('position');

    if (
      array instanceof Float32Array &&
      array.every(Number.isFinite) &&
      array.some(Boolean)
    ) {
      return array;
    }
  } catch {
    // Same message as when the coordinates are wrong
  }
  throw new FeatureError('This STL file could not be read.');
}
