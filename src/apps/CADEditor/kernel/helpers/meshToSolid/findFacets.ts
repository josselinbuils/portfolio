import { Vector3 } from 'three';

import { getCross, type Mesh } from './readMesh';

/** Flat area of a mesh, made of triangles that touch each other. */
export type Facet = {
  center: Vector3;
  neighbors: Set<Facet>;
  normal: Vector3;
  /** Indices of the points of the mesh. */
  points: number[];
  triangles: number[];
};

/** Triangles that have different labels are kept apart. */
export function findFacets(
  mesh: Mesh,
  triangles: number[],
  tolerance: number,
  labels = new Map<number, unknown>(),
): Facet[] {
  const { corners, points, twins } = mesh;
  const facets = new Map<number, Facet>();
  const getPoints = (triangle: number) =>
    corners.slice(triangle * 3, triangle * 3 + 3);
  const getNeighbors = (triangle: number) =>
    twins
      .slice(triangle * 3, triangle * 3 + 3)
      .flatMap((twin) => (twin < 0 ? [] : Math.floor(twin / 3)));
  const normals = new Map(
    triangles.map((triangle) => [triangle, getCross(mesh, triangle)]),
  );

  // The largest triangles give the most accurate planes
  for (const seed of triangles.toSorted(
    (a, b) => normals.get(b)!.lengthSq() - normals.get(a)!.lengthSq(),
  )) {
    if (facets.has(seed)) {
      continue;
    }
    const center = points[corners[seed * 3]].clone();
    const normal = new Vector3();
    const facet: Facet = {
      center,
      neighbors: new Set(),
      normal,
      points: [],
      triangles: [],
    };
    const facetPoints = new Set<number>();
    const queue = [seed];
    let area = 0;

    for (const triangle of queue) {
      const indices = getPoints(triangle);
      const length = normal.length();

      if (
        facets.has(triangle) ||
        labels.get(triangle) !== labels.get(seed) ||
        indices.some(
          (index) =>
            Math.abs(normal.dot(points[index]) - normal.dot(center)) >
            tolerance * length,
        )
      ) {
        continue;
      }
      const triangleNormal = normals.get(triangle)!;
      const triangleArea = triangleNormal.length();
      const triangleCenter = new Vector3();

      indices.forEach((index) => {
        facetPoints.add(index);
        triangleCenter.addScaledVector(points[index], 1 / 3);
      });
      area += triangleArea;
      normal.add(triangleNormal);

      if (area > 0) {
        center.lerp(triangleCenter, triangleArea / area);
      }
      facet.triangles.push(triangle);
      facets.set(triangle, facet);
      queue.push(...getNeighbors(triangle));
    }
    normal.normalize();
    facet.points = [...facetPoints];
  }

  for (const [triangle, facet] of facets) {
    getNeighbors(triangle).forEach((neighbor) =>
      facet.neighbors.add(facets.get(neighbor)!),
    );
    facet.neighbors.delete(facet);
  }
  return [...new Set(facets.values())];
}

export function getFacetPoints({ points }: Mesh, facets: Facet[]): Vector3[] {
  return [...new Set(facets.flatMap((facet) => facet.points))].map(
    (index) => points[index],
  );
}
