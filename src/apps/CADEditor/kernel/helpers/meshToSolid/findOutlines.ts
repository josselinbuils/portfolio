import { Vector3 } from 'three';

import { getPlaneAxes } from '../../../utils/plane';
import { getNextHalfEdge, type Mesh } from './readMesh';
import {
  createSurface,
  getOrigin,
  getSweep,
  getTurns,
  projectOnSurfaces,
  type Surface,
} from './surface';

/** Future edge, between two regions. */
export type Boundary = {
  /** Its ends are vertices, shared with the other boundaries. */
  points: Vector3[];
  surfaces: Surface[];
};

export type Outline = {
  /** Counterclockwise when they are seen from the outside. */
  loops: Side[][];
  /** The one of the region, turned to suit the loops. */
  surface: Surface;
};

/** Future face: triangles of the mesh that are on a same surface. */
export type Region = {
  /** True for a hole, whose material is on the outer side of the surface. */
  isReversed: boolean;
  surface: Surface;
  triangles: number[];
};

type Side = { boundary: Boundary; isReversed: boolean };

/**
 * A step is a half-edge that starts at a point of the mesh, or at the one
 * inserted in its middle when 0.5 is added to it.
 */
type Step = number;

export function findOutlines(
  { corners, points, twins }: Mesh,
  regions: Region[],
  tolerance: number,
): Outline[] {
  const boundaries = new Map<Step, Side>();
  const insertedPoints = new Map<Step, Vector3>();
  const regionOf = new Map(
    regions.flatMap((region) =>
      region.triangles.map((triangle) => [triangle, region]),
    ),
  );
  const starts = new Set<Vector3>();
  const surfacesOf = new Map<Vector3, Set<Surface>>();
  const boundaryCounts = new Map<Vector3, number>();
  const vertices = new Map<Vector3, Vector3>();

  for (const [halfEdge, corner] of corners.entries()) {
    const region = getRegion(halfEdge);

    if (region) {
      const point = points[corner];
      addSurface(point, region.surface);

      if (isBoundary(halfEdge)) {
        boundaryCounts.set(point, (boundaryCounts.get(point) ?? 0) + 1);
      }
      // No surface tells the shape of an open edge between its points
      if (twins[halfEdge] < 0) {
        starts.add(point).add(points[corners[getNextHalfEdge(halfEdge)]]);
      }
    }
  }
  boundaryCounts.forEach((count, point) => {
    if (count !== 2) {
      starts.add(point);
    }
  });
  const outlines = regions.map((region) => {
    const loops = findLoops(region);

    return {
      loops,
      surface:
        region.surface.kind === 'sphere'
          ? turnSphere(region, loops)
          : region.surface,
    };
  });

  for (const { loops, surface } of outlines) {
    // The points where the seams end are at the same angle on every loop
    for (const { constraint, getAngle } of getTurns(surface)) {
      loops.forEach((loop) => insertStart(loop, constraint, getAngle));
    }
  }
  return outlines.map(({ loops, surface }) => ({
    loops: loops.map((loop) =>
      findSides(
        loop.flatMap((halfEdge) =>
          insertedPoints.has(halfEdge + 0.5)
            ? [halfEdge, halfEdge + 0.5]
            : [halfEdge],
        ),
      ),
    ),
    surface,
  }));

  function addSurface(point: Vector3, surface: Surface): void {
    surfacesOf.set(point, (surfacesOf.get(point) ?? new Set()).add(surface));
  }

  function findSides(loop: Step[]): Side[] {
    if (!loop.some((step) => starts.has(getPoint(step)))) {
      starts.add(getPoint(loop[0]));
    }
    const offset = loop.findIndex((step) => starts.has(getPoint(step)));
    const chains: Step[][] = [];

    for (const step of [...loop.slice(offset), ...loop.slice(0, offset)]) {
      if (starts.has(getPoint(step))) {
        chains.push([]);
      }
      chains.at(-1)!.push(step);
    }
    return chains.map((chain, index) => {
      const existing = boundaries.get(chain[0]);

      if (existing) {
        return existing;
      }
      const [end] = chains[(index + 1) % chains.length];
      const last = Math.floor(chain.at(-1)!);
      const boundary = {
        points: [
          getVertex(getPoint(chain[0])),
          ...chain.slice(1).map(getPoint),
          getVertex(getPoint(end)),
        ],
        surfaces: [last, twins[last]].flatMap(
          (halfEdge) => getRegion(halfEdge)?.surface ?? [],
        ),
      };
      // The region on the other side goes through it from its end
      boundaries.set(
        Number.isInteger(end) ? twins[last] : twins[Math.floor(end)] + 0.5,
        { boundary, isReversed: true },
      );
      return { boundary, isReversed: false };
    });
  }

  function findLoops({ triangles }: Region): number[][] {
    const remaining = new Set(
      triangles
        .flatMap((triangle) => [0, 1, 2].map((corner) => triangle * 3 + corner))
        .filter(isBoundary),
    );
    const loops: number[][] = [];

    for (const start of remaining) {
      const loop: number[] = [];
      let halfEdge = start;

      do {
        loop.push(halfEdge);
        remaining.delete(halfEdge);
        halfEdge = getNextHalfEdge(halfEdge);

        while (!isBoundary(halfEdge)) {
          halfEdge = getNextHalfEdge(twins[halfEdge]);
        }
      } while (halfEdge !== start);
      loops.push(loop);
    }
    return loops;
  }

  function getPoint(step: Step): Vector3 {
    return insertedPoints.get(step) ?? points[corners[step]];
  }

  function getRegion(halfEdge: number): Region | undefined {
    return regionOf.get(Math.floor(halfEdge / 3));
  }

  /** The points of the mesh are rounded, vertices are really on their surfaces. */
  function getVertex(point: Vector3): Vector3 {
    const existing = vertices.get(point);

    if (existing) {
      return existing;
    }
    const projection = projectOnSurfaces(
      point,
      [...surfacesOf.get(point)!],
      tolerance,
    );
    const vertex =
      projection.distanceTo(point) < 2 * tolerance ? projection : point;
    vertices.set(point, vertex);

    return vertex;
  }

  /** Does nothing if the loop does not go all around. */
  function insertStart(
    loop: number[],
    constraint: Surface,
    getAngle: (point: Vector3) => number,
  ): void {
    const angles = loop.map((halfEdge) => getAngle(getPoint(halfEdge)));

    if (Math.abs(getSweep([...angles, angles[0]])) < Math.PI) {
      return;
    }
    const index = angles.findIndex((angle, position) => {
      const nextAngle = angles[(position + 1) % angles.length];
      return (
        Math.abs(angle - nextAngle) < Math.PI &&
        Math.sign(angle) !== Math.sign(nextAngle)
      );
    });

    if (index < 0) {
      return;
    }
    const halfEdge = loop[index];
    const twin = twins[halfEdge];
    const start = getPoint(halfEdge);
    const end = getPoint(loop[(index + 1) % loop.length]);
    const nextAngle = angles[(index + 1) % angles.length];

    if (insertedPoints.has(halfEdge + 0.5)) {
      return;
    }
    const surfaces = [halfEdge, twin].flatMap(
      (side) => getRegion(side)?.surface ?? [],
    );
    const crossing = start
      .clone()
      .lerp(end, angles[index] / (angles[index] - nextAngle));
    const point = [surfaces, surfaces.slice(0, 1)]
      .map((group) =>
        projectOnSurfaces(crossing, [...group, constraint], tolerance),
      )
      // Surfaces almost tangent to each other cross far away
      .find(
        (projection) => projection.distanceTo(crossing) < start.distanceTo(end),
      );

    if (!point) {
      return;
    }
    const existing = [start, end].find(
      (vertex) => vertex.distanceTo(point) < 10 * tolerance,
    );

    if (existing) {
      starts.add(existing);
    } else {
      insertedPoints.set(halfEdge + 0.5, point);
      insertedPoints.set(twin + 0.5, point);
      starts.add(point);
      surfaces.forEach((surface) => addSurface(point, surface));
    }
  }

  function isBoundary(halfEdge: number): boolean {
    return getRegion(halfEdge) !== getRegion(twins[halfEdge]);
  }

  /** Keeps the poles out of the region, or in the middle of its largest loop. */
  function turnSphere(
    { isReversed, surface }: Region,
    loops: number[][],
  ): Surface {
    const center = getOrigin(surface);
    const loopsPoints = loops.map((loop) =>
      loop.map((halfEdge) => getPoint(halfEdge).clone().sub(center)),
    );
    const axis = loopsPoints
      .map((loop) =>
        loop.reduce(
          (sum, point, index) =>
            sum.add(
              loop
                .at(index - 1)!
                .clone()
                .cross(point),
            ),
          new Vector3(),
        ),
      )
      .reduce(
        (a, b) => (b.length() > a.length() ? b : a),
        new Vector3(0, 0, 1e-9),
      )
      .normalize()
      .multiplyScalar(isReversed ? -1 : 1);
    const isSmall =
      loops.length > 0 &&
      loopsPoints.flat().every((point) => point.dot(axis) > 0.1 * surface.tube);

    return createSurface(
      'sphere',
      center,
      isSmall
        ? new Vector3(...getPlaneAxes({ normal: axis.toArray() }).x)
        : axis,
      { tube: surface.tube },
    );
  }
}
