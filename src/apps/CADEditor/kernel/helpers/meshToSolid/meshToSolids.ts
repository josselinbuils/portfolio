import type { TopoDS_Shell } from 'replicad-opencascadejs';

import { cast, getOC, localGC, type Shape3D } from 'replicad';
import { Box3 } from 'three';

import { FeatureError } from '../FeatureError';
import { buildShell } from './buildShell';
import { type CurvedRegion, findCurvedRegions } from './findCurvedRegions';
import { type Facet, findFacets, getFacetPoints } from './findFacets';
import { type Region } from './findOutlines';
import { cleanSurface } from './fitSurface';
import { getCorners, getCross, type Mesh, readMesh } from './readMesh';
import {
  createSurface,
  getDistance,
  getNormal,
  moveOrigin,
  type Surface,
} from './surface';

const MAX_ATTEMPTS = 5;
const MAX_FACES = 20_000;
/** Beyond, looking for a few stray triangles takes too long. */
const MAX_REFINED_FACES = 5000;
/** Of a tetrahedron. */
const MIN_TRIANGLES = 4;

type Part = {
  box: Box3;
  faceCount: number;
  isCavity: boolean;
  isExact: boolean;
  shell: TopoDS_Shell;
};

/**
 * Finds the flat and curved faces that an STL file, or a list of triangles,
 * approximates.
 */
export function meshToSolids(data: ArrayBuffer | Float32Array): Shape3D[] {
  const mesh = readMesh(data);
  const groups = splitMesh(mesh);
  const volumes = groups.filter(({ length }) => length >= MIN_TRIANGLES);
  const parts: Part[] = [];
  let maxFaces = MAX_FACES;

  for (const triangles of volumes.length > 0 ? volumes : groups) {
    const part = createPart(mesh, triangles, maxFaces);
    parts.push(part);
    maxFaces -= part.faceCount;
  }
  const bodies = parts.filter(({ isCavity }) => !isCavity);
  const cavities = Map.groupBy(
    parts.filter(({ isCavity }) => isCavity),
    ({ box }) =>
      bodies
        .filter((body) => body.box.containsBox(box))
        .sort((a, b) => getDiagonal(a.box) - getDiagonal(b.box))
        .at(0),
  );

  return [
    ...bodies.map((body) => [body, ...(cavities.get(body) ?? [])]),
    // The triangles of these bodies are turned inside out
    ...(cavities.get(undefined) ?? []).map((body) => {
      body.shell.Reverse();
      return [body];
    }),
  ].map(createSolid);
}

function checkFaceCount(count: number, max: number): void {
  if (count > max) {
    throw new FeatureError(
      `This mesh is too detailed to be edited: it would have more than ${MAX_FACES.toLocaleString('en')} faces.`,
    );
  }
}

function createPart(mesh: Mesh, triangles: number[], maxFaces: number): Part {
  const points = triangles.flatMap((triangle) => getCorners(mesh, triangle));
  const box = new Box3().setFromPoints(points);
  const size = getDiagonal(box);
  const tolerance = 1e-5 * size + 4 * mesh.rounding;
  const volume = points.reduce(
    (sum, point, index) =>
      index % 3 === 0
        ? sum +
          point.dot(points[index + 1].clone().cross(points[index + 2])) / 6
        : sum,
    0,
  );
  const facetTolerance = 1e-7 * size + 4 * mesh.rounding;
  const { curved: allCurved, facets } = findShapes(
    mesh,
    triangles,
    [facetTolerance, tolerance],
    maxFaces,
  );
  let curved = allCurved;

  for (let attempt = 1; ; attempt++) {
    const regions = createRegions(
      mesh,
      facets,
      curved,
      1e-6 * size + mesh.rounding,
    );
    checkFaceCount(regions.length, maxFaces);
    const { failures, shell } = buildShell(mesh, regions, tolerance);

    if (
      failures.size === 0 &&
      isFaithful(shell, volume, getGapVolume(mesh, regions))
    ) {
      return {
        box,
        faceCount: regions.length,
        isCavity: volume < 0,
        isExact: true,
        shell,
      };
    }
    shell.delete();

    if (curved.length === 0) {
      break;
    }
    // The areas that do not give a valid face stay made of flat facets
    const remaining = curved.filter(
      (_, index) => !failures.has(regions[index].surface),
    );
    curved =
      remaining.length < curved.length && attempt < MAX_ATTEMPTS
        ? remaining
        : [];
  }
  // The mesh is open or crosses itself: its triangles are taken as they are
  checkFaceCount(triangles.length, maxFaces);
  const { shell } = buildShell(
    mesh,
    triangles.map((triangle) => ({
      isReversed: false,
      surface: createSurface(
        'plane',
        getCorners(mesh, triangle)[0],
        getCross(mesh, triangle),
      ),
      triangles: [triangle],
    })),
    tolerance,
  );
  return {
    box,
    faceCount: triangles.length,
    isCavity: volume < 0,
    isExact: false,
    shell,
  };
}

function createRegions(
  mesh: Mesh,
  facets: Facet[],
  curvedRegions: CurvedRegion[],
  tolerance: number,
): Region[] {
  const curvedFacets = new Set(
    curvedRegions.flatMap((region) => region.facets),
  );

  return [
    ...curvedRegions.map((region) => {
      const [facet] = region.facets;
      const [point] = getFacetPoints(mesh, [facet]);
      const surface = cleanSurface(
        moveOrigin(region.surface, point),
        getFacetPoints(mesh, region.facets),
        tolerance,
      );
      return {
        isReversed: getNormal(surface, point).dot(facet.normal) < 0,
        surface,
        triangles: region.facets.flatMap(({ triangles }) => triangles),
      };
    }),
    ...facets
      .filter((facet) => !curvedFacets.has(facet))
      .map((facet) => ({
        isReversed: false,
        surface: cleanSurface(
          createSurface('plane', facet.center, facet.normal),
          getFacetPoints(mesh, [facet]),
          tolerance,
        ),
        triangles: facet.triangles,
      })),
  ];
}

function createSolid(parts: Part[]): Shape3D {
  const builder = new (getOC().BRepBuilderAPI_MakeSolid)();
  parts.forEach(({ shell }) => builder.Add(shell));
  const solid = cast(builder.Solid()).asShape3D();

  builder.delete();
  parts.forEach(({ shell }) => shell.delete());

  return parts.every(({ isExact }) => isExact)
    ? solid
    : solid.simplify().asShape3D();
}

function findShapes(
  mesh: Mesh,
  triangles: number[],
  tolerances: [number, number],
  maxFaces: number,
): { curved: CurvedRegion[]; facets: Facet[] } {
  const first = find();
  const strays =
    first.faceCount < MAX_REFINED_FACES
      ? findStrayTriangles(mesh, first, tolerances[1])
      : undefined;
  const second = strays?.size ? find(strays) : first;

  return second.faceCount < first.faceCount ? second : first;

  function find(labels?: Map<number, Surface>) {
    const facets = findFacets(mesh, triangles, tolerances[0], labels);
    const curved = findCurvedRegions(facets, mesh, tolerances, maxFaces);
    const curvedCount = curved.flatMap((region) => region.facets).length;

    return {
      curved,
      faceCount: curved.length + facets.length - curvedCount,
      facets,
    };
  }
}

/**
 * A triangle of a curved surface can be, by chance, in the same plane as one of
 * the surface beside it. Returns the surface that each triangle left is on.
 */
function findStrayTriangles(
  mesh: Mesh,
  { curved, facets }: { curved: CurvedRegion[]; facets: Facet[] },
  tolerance: number,
): Map<number, Surface> {
  const strays = new Map<number, Surface>();
  const surfaces = new Map(
    curved.flatMap((region) =>
      region.facets.map((facet) => [facet, region.surface]),
    ),
  );

  for (const facet of facets.filter((item) => !surfaces.has(item))) {
    const nearby = new Set(
      [...facet.neighbors].flatMap((neighbor) => surfaces.get(neighbor) ?? []),
    );
    for (const triangle of facet.triangles) {
      const corners = getCorners(mesh, triangle);
      let minError = tolerance;

      for (const surface of nearby) {
        const error = Math.max(
          ...corners.map((point) => Math.abs(getDistance(surface, point))),
        );
        if (
          error < minError &&
          Math.abs(getNormal(surface, corners[0]).dot(facet.normal)) > 0.9
        ) {
          minError = error;
          strays.set(triangle, surface);
        }
      }
    }
  }
  return strays;
}

function getDiagonal({ max, min }: Box3): number {
  return min.distanceTo(max);
}

/** Volume between the triangles and the surfaces that they approximate. */
function getGapVolume(mesh: Mesh, regions: Region[]): number {
  let volume = 0;

  for (const { isReversed, surface, triangles } of regions) {
    if (surface.kind !== 'plane') {
      for (const triangle of triangles) {
        const [a, b, c] = getCorners(mesh, triangle);
        // Exact when the gap is a polynomial of degree 2
        const distances = [
          [a, b],
          [b, c],
          [c, a],
        ].map(([start, end]) =>
          getDistance(surface, start.clone().lerp(end, 0.5)),
        );
        volume +=
          ((isReversed ? 1 : -1) *
            getCross(mesh, triangle).length() *
            (distances[0] + distances[1] + distances[2])) /
          6;
      }
    }
  }
  return volume;
}

/** Tells whether a shell is closed, valid, and has the volume of the mesh. */
function isFaithful(
  shell: TopoDS_Shell,
  meshVolume: number,
  gapVolume: number,
): boolean {
  const oc = getOC();
  const [register, free] = localGC();
  const analyzer = register(
    new oc.BRepCheck_Analyzer(shell, true, false, false),
  );
  const properties = register(new oc.GProp_GProps());
  oc.BRepGProp.VolumeProperties(shell, properties, false, false, false);
  const error = Math.abs(properties.Mass() - meshVolume - gapVolume);
  const isValid =
    oc.BRep_Tool.IsClosed(shell) &&
    analyzer.IsValid() &&
    error < 1e-4 * Math.abs(meshVolume) + 0.1 * Math.abs(gapVolume);

  free();
  return isValid;
}

/** Groups the triangles that touch each other. */
function splitMesh({ corners, twins }: Mesh): number[][] {
  const visited = new Set<number>();
  const groups: number[][] = [];

  for (let start = 0; start < corners.length / 3; start++) {
    if (!visited.has(start)) {
      const group = new Set([start]);

      for (const triangle of group) {
        visited.add(triangle);

        for (const twin of twins.slice(triangle * 3, triangle * 3 + 3)) {
          if (twin >= 0) {
            group.add(Math.floor(twin / 3));
          }
        }
      }
      groups.push([...group]);
    }
  }
  return groups;
}
