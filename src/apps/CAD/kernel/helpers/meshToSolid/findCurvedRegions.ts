import { Vector3 } from 'three';

import { getPlaneAxes } from '../../../utils/plane';
import { type Facet, getFacetPoints } from './findFacets';
import { fitBall, fitSurface, solve, solveLeastSquares } from './fitSurface';
import { getCorners, getNextHalfEdge, type Mesh } from './readMesh';
import {
  createSurface,
  getAngle,
  getDistance,
  getNormal,
  getProfilePoint,
  type Surface,
} from './surface';

export type CurvedRegion = {
  facets: Facet[];
  surface: Surface;
};

/** Between two strips: the sides of a dodecagon stay flat, a coarse circle does not. */
const MAX_ANGLE = (29.5 * Math.PI) / 180;
const MAX_ANGLE_COSINE = Math.cos(MAX_ANGLE);
/** Beyond, a cone is mostly a plane with inaccurate points. */
const MAX_CONE_ANGLE = 1.4;
const MAX_FIT_POINTS = 300;
/** Between a guess and the facets that it comes from, relative to their size. */
const MAX_GAP = 0.03;
const MAX_PATCH_SIZE = 100;
const MAX_SEED_POINTS = 64;
const MIN_STRIPS = 3;
/** Any 5 points are on a cylinder, and any 7 points on a torus. */
const MIN_POINTS = 8;
const SAMPLES = 500;
/** Below 45 degrees, the usual angle of a chamfer. */
const PATCH_COSINE = Math.cos((41 * Math.PI) / 180);

/**
 * Groups the facets whose points are all on a same curved surface, the largest
 * groups first. Each tolerance applies to what is left by the previous one.
 * Finds nothing when far more than `maxFlatFacets` would remain, which is long.
 */
export function findCurvedRegions(
  facets: Facet[],
  mesh: Mesh,
  tolerances: number[],
  maxFlatFacets: number,
): CurvedRegion[] {
  const { corners, points, twins } = mesh;
  const regions: CurvedRegion[] = [];
  const facetsByPoint = new Map<number, Facet[]>();
  const free = new Set(facets);
  const openPoints = new Set(
    twins.flatMap((twin, halfEdge) =>
      twin < 0 ? [corners[halfEdge], corners[getNextHalfEdge(halfEdge)]] : [],
    ),
  );
  let tolerance = tolerances.at(-1)!;

  facets.forEach((facet) =>
    facet.points.forEach((point) =>
      facetsByPoint.set(point, [...(facetsByPoint.get(point) ?? []), facet]),
    ),
  );

  if (estimateFlatFacets() > 2 * maxFlatFacets) {
    return [];
  }
  for (tolerance of tolerances) {
    let seeds = [...free].filter(
      (facet) => facet.points.length <= MAX_SEED_POINTS,
    );
    while (seeds.length > 0) {
      const covered = findRegions(seeds);
      seeds = seeds.filter((seed) => covered.has(seed) && free.has(seed));
    }
  }
  return regions;

  function estimateFlatFacets(): number {
    if (facets.length <= 2 * maxFlatFacets) {
      return 0;
    }
    const interval = Math.ceil(facets.length / SAMPLES);
    const samples = facets.filter((_, index) => index % interval === 0);
    const covered = new Set(
      findCandidates(samples).flatMap((region) => region.facets),
    );
    const flatCount = samples.filter((facet) => !covered.has(facet)).length;

    return (facets.length * flatCount) / samples.length;
  }

  /** They may overlap each other. */
  function findCandidates(seeds: Facet[]): CurvedRegion[] {
    const candidates: CurvedRegion[] = [];
    const covered = new Set<Facet>();

    for (const seed of seeds) {
      if (!covered.has(seed)) {
        const region = findLargestRegion(seed);

        if (region) {
          candidates.push(region);
          region.facets.forEach((facet) => covered.add(facet));
        }
      }
    }
    return candidates;
  }

  function findLargestRegion(seed: Facet): CurvedRegion | undefined {
    let largest: CurvedRegion | undefined;

    for (const { patch, surface } of guessSurfaces(seed)) {
      const region = growRegion(seed, patch, surface);

      if (region && region.facets.length > (largest?.facets.length ?? 0)) {
        largest = region;
      }
    }
    return largest;
  }

  /** Returns the facets that could be in a region. */
  function findRegions(seeds: Facet[]): Set<Facet> {
    const candidates = findCandidates(seeds).sort(
      (a, b) => b.facets.length - a.facets.length,
    );

    for (const region of candidates) {
      if (region.facets.every((facet) => free.has(facet))) {
        regions.push(region);
        region.facets.forEach((facet) => free.delete(facet));
      }
    }
    return new Set(candidates.flatMap((region) => region.facets));
  }

  function growRegion(
    seed: Facet,
    patch: Facet[],
    guess: Surface,
  ): CurvedRegion | undefined {
    let region = patch;
    let surface = guess;
    const patchPoints = getFacetPoints(mesh, patch);
    const size = Math.max(
      ...patchPoints.map((point) => point.distanceTo(patchPoints[0])),
    );

    if (
      patchPoints.some(
        (point) =>
          Math.abs(getDistance(guess, point)) > tolerance + MAX_GAP * size,
      )
    ) {
      return undefined;
    }
    for (;;) {
      const regionPoints = getFacetPoints(mesh, region);
      const interval = Math.ceil(regionPoints.length / MAX_FIT_POINTS);
      surface = fitSurface(
        surface,
        regionPoints.filter((_, index) => index % interval === 0),
      );
      const grown = getFacetsOn(surface, seed);

      if (grown.length <= region.length) {
        region = grown;
        break;
      }
      region = grown;
    }
    const regionPoints = getFacetPoints(mesh, region);

    if (!isCurved(surface, regionPoints)) {
      return undefined;
    }
    if (isRuled(surface) || hasInnerPoints(region)) {
      return { facets: region, surface };
    }
    // Both circles of a chamfer are also on a sphere
    return surface.kind === 'sphere'
      ? growRegion(seed, region, guessCone(region))
      : undefined;
  }

  function hasInnerPoints(region: Facet[]): boolean {
    const group = new Set(region);

    return region.some((facet) =>
      facet.points.some(
        (point) =>
          !openPoints.has(point) &&
          facetsByPoint.get(point)!.every((other) => group.has(other)),
      ),
    );
  }

  function getFacetsOn(surface: Surface, seed: Facet): Facet[] {
    const side = getNormal(surface, points[seed.points[0]]).dot(seed.normal);

    if (!isChord(seed)) {
      return [];
    }
    const found = new Set([seed]);

    for (const facet of found) {
      for (const neighbor of facet.neighbors) {
        if (
          !found.has(neighbor) &&
          neighbor.normal.dot(facet.normal) > MAX_ANGLE_COSINE &&
          isChord(neighbor)
        ) {
          found.add(neighbor);
        }
      }
    }
    // A few triangles are more inclined, especially on spheres
    for (const facet of found) {
      for (const neighbor of facet.neighbors) {
        if (!found.has(neighbor) && neighbor.points.length === 3) {
          const count = found.intersection(neighbor.neighbors).size;

          if (
            (count === 3 || (count === 2 && surface.kind === 'sphere')) &&
            getCosine(neighbor) > (count === 3 ? -0.5 : 0.5) &&
            isClose(neighbor, 0.1)
          ) {
            found.add(neighbor);
          }
        }
      }
    }
    return [...found];

    /** Smallest cosine between the normals of a facet and of the surface, -1 when it is not on it. */
    function getCosine(facet: Facet): number {
      const facetPoints = facet.points.map((index) => points[index]);

      return free.has(facet) &&
        facetPoints.every(
          (point) => Math.abs(getDistance(surface, point)) < tolerance,
        )
        ? Math.min(
            ...facetPoints
              // There is no normal at the apex of a cone
              .filter(
                (point) =>
                  surface.kind !== 'cone' ||
                  getProfilePoint(surface, point)[0] > 10 * tolerance,
              )
              .map(
                (point) =>
                  getNormal(surface, point).dot(facet.normal) * Math.sign(side),
              ),
          )
        : -1;
    }

    function isChord(facet: Facet): boolean {
      const cosine = getCosine(facet);

      return (
        cosine > MAX_ANGLE_COSINE &&
        // Chords get away from the surface according to the angle at their ends
        isClose(facet, Math.tan(Math.acos(Math.min(1, cosine)) / 2))
      );
    }

    /** Compares the distance from the middle of each edge to its length. */
    function isClose(facet: Facet, maxRatio: number): boolean {
      return facet.triangles.every((triangle) => {
        const [a, b, c] = getCorners(mesh, triangle);

        return [
          [a, b],
          [b, c],
          [c, a],
        ].every(
          ([start, end]) =>
            Math.abs(getDistance(surface, start.clone().lerp(end, 0.5))) <
            maxRatio * start.distanceTo(end) + tolerance,
        );
      });
    }
  }

  function* guessSurfaces(
    seed: Facet,
  ): Generator<{ patch: Facet[]; surface: Surface }> {
    const smooth = [...seed.neighbors].filter(
      (facet) =>
        free.has(facet) && facet.normal.dot(seed.normal) > MAX_ANGLE_COSINE,
    );

    for (const [a, b] of getOppositePairs(seed, smooth)) {
      const patch = [seed, a, b];
      yield {
        patch,
        surface: guessCylinder(patch, getFacetPoints(mesh, patch)),
      };
      yield { patch, surface: guessCone(patch) };
    }
    const around = [
      ...new Set(seed.points.flatMap((point) => facetsByPoint.get(point)!)),
    ].filter(
      (facet) =>
        free.has(facet) && facet.normal.dot(seed.normal) > PATCH_COSINE,
    );

    if (around.length > 3) {
      const patchPoints = getFacetPoints(mesh, around);
      const { center, radius } = fitBall(
        patchPoints.map((point) => point.toArray()),
      );
      yield {
        patch: around,
        surface: createSurface('sphere', new Vector3(...center), seed.normal, {
          tube: radius,
        }),
      };
      yield { patch: around, surface: guessTorus(seed, around, patchPoints) };
      const wide = getWidePatch(seed);
      yield { patch: wide, surface: guessCone(wide) };
    }
  }

  /** The normals of a cone are too close to each other on a few facets. */
  function getWidePatch(seed: Facet): Facet[] {
    const patch = new Set([seed]);

    for (const facet of patch) {
      for (const neighbor of facet.neighbors) {
        if (
          patch.size < MAX_PATCH_SIZE &&
          free.has(neighbor) &&
          neighbor.normal.dot(seed.normal) > PATCH_COSINE
        ) {
          patch.add(neighbor);
        }
      }
    }
    return [...patch];
  }
}

/** Pairs of neighbors on both sides of a facet. */
function getOppositePairs(seed: Facet, neighbors: Facet[]): [Facet, Facet][] {
  const directions = neighbors.map((facet) =>
    facet.normal.clone().sub(seed.normal).normalize(),
  );
  return neighbors.flatMap((facet, index) => {
    const cosines = directions.map((direction) =>
      direction.dot(directions[index]),
    );
    const opposite = cosines.indexOf(Math.min(...cosines));

    // The same pair may come from its other facet
    return cosines[opposite] < 0 &&
      (index < opposite ||
        directions.some(
          (direction) =>
            direction.dot(directions[opposite]) < cosines[opposite],
        ))
      ? [[facet, neighbors[opposite]] as [Facet, Facet]]
      : [];
  });
}

/** Its planes all go through its apex, with the same angle to its axis. */
function guessCone(patch: Facet[]): Surface {
  const normals = patch.map(({ normal }) => normal.toArray());
  const axis = new Vector3(
    ...solveLeastSquares(
      normals,
      patch.map(() => 1),
    ),
  );
  const apex = new Vector3(
    ...solveLeastSquares(
      normals,
      patch.map(({ center, normal }) => center.dot(normal)),
    ),
  );
  const sine = 1 / axis.length();
  axis.normalize();
  const height = patch[0].center.clone().sub(apex).dot(axis);
  const angle = Math.sign(height) * Math.asin(Math.min(1, sine));

  return createSurface('cone', apex.addScaledVector(axis, height), axis, {
    angle,
    radius: height * Math.tan(angle),
  });
}

function guessCylinder([, a, b]: Facet[], points: Vector3[]): Surface {
  const axis = a.normal.clone().cross(b.normal).normalize();
  const plane = getPlaneAxes({ normal: axis.toArray() });
  const x = new Vector3(...plane.x);
  const y = new Vector3(...plane.y);
  const {
    center: [centerX, centerY],
    radius,
  } = fitBall(points.map((point) => [point.dot(x), point.dot(y)]));

  return createSurface(
    'cylinder',
    x
      .multiplyScalar(centerX)
      .addScaledVector(y, centerY)
      .addScaledVector(axis, axis.dot(points[0])),
    axis,
    { radius },
  );
}

/** The normals of a surface of revolution all cross its axis. */
function guessTorus(seed: Facet, patch: Facet[], points: Vector3[]): Surface {
  const rows = patch.map(({ center, normal }) => [
    ...normal.toArray(),
    ...center.clone().sub(seed.center).cross(normal).toArray(),
  ]);
  const matrix = rows[0].map((_, i) =>
    rows[0].map(
      (__, j) =>
        rows.reduce((sum, row) => sum + row[i] * row[j], 0) +
        (i === j ? 1e-12 : 0),
    ),
  );
  // Inverse iteration: converges to the eigenvector of the smallest eigenvalue
  let line = [1, 1, 1, 1, 1, 1];

  for (let step = 0; step < 4; step++) {
    line = solve(matrix, line);
    const length = Math.hypot(...line);
    line = line.map((value) => value / length);
  }
  const moment = new Vector3(...line.slice(0, 3));
  const axis = new Vector3(...line.slice(3));
  const origin = axis
    .clone()
    .cross(moment)
    .divideScalar(axis.lengthSq())
    .add(seed.center);
  axis.normalize();
  const {
    center: [radius, height],
    radius: tube,
  } = fitBall(
    points.map((point) =>
      getProfilePoint(createSurface('torus', origin, axis), point),
    ),
  );

  return createSurface('torus', origin.addScaledVector(axis, height), axis, {
    radius,
    tube,
  });
}

/** A few facets can be on many surfaces. */
function isCurved(surface: Surface, points: Vector3[]): boolean {
  if (points.length < MIN_POINTS) {
    return false;
  }
  const angles: number[][] = [];

  if (surface.kind !== 'sphere') {
    angles.push(points.map((point) => getAngle(surface, point)));
  }
  if (surface.kind === 'sphere' || surface.kind === 'torus') {
    angles.push(
      points.map((point) => {
        const [r, z] = getProfilePoint(surface, point);
        return Math.atan2(z, r - surface.radius);
      }),
    );
  }
  return (
    surface.radius >= 0 &&
    Math.abs(surface.angle) < MAX_CONE_ANGLE &&
    angles.every(isRegular)
  );
}

/** Four lines are also on a same cylinder around a plate whose edges are rounded. */
function isRegular(angles: number[]): boolean {
  const sorted = angles.toSorted((a, b) => a - b);
  const steps = sorted
    .slice(1)
    .map((angle, index) => angle - sorted[index])
    .filter((step) => step > 1e-3);

  return (
    steps.length >= MIN_STRIPS &&
    (steps.length > MIN_STRIPS || Math.max(...steps) < 2 * Math.min(...steps))
  );
}

function isRuled({ kind }: Surface): boolean {
  return kind === 'cone' || kind === 'cylinder';
}
