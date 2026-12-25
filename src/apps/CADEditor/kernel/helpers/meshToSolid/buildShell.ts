import type {
  TopoDS_Edge,
  TopoDS_Face,
  TopoDS_Shell,
  TopoDS_Vertex,
} from 'replicad-opencascadejs';

import { getOC, localGC } from 'replicad';
import { type Vector3 } from 'three';

import { buildEdge } from './buildEdge';
import { buildFace } from './buildFace';
import {
  type Boundary,
  findOutlines,
  type Outline,
  type Region,
} from './findOutlines';
import { getCorners, getCross, type Mesh } from './readMesh';
import {
  getAngle,
  getAxis,
  getDistance,
  getOrigin,
  getProfilePoint,
  getSweep,
  type Surface,
} from './surface';

const CONFUSION = 1e-7;

/** The surfaces to give up, when faces could not be built, come with the shell. */
export function buildShell(
  mesh: Mesh,
  regions: Region[],
  tolerance: number,
): { failures: Set<Surface>; shell: TopoDS_Shell } {
  const [register, free] = localGC();
  const { BRepLib, TopoDS } = getOC();
  const edges = new Map<Boundary, TopoDS_Edge>();
  const failures = new Set<Surface>();
  const outlines = findOutlines(mesh, regions, tolerance);
  const vertices = new Map<Vector3, TopoDS_Vertex>();
  const vertexErrors = new Map<Vector3, number>();

  for (const { boundary } of outlines.flatMap(({ loops }) => loops.flat())) {
    for (const point of [boundary.points[0], boundary.points.at(-1)!]) {
      vertexErrors.set(
        point,
        Math.max(
          vertexErrors.get(point) ?? 0,
          ...boundary.surfaces.map((surface) =>
            Math.abs(getDistance(surface, point)),
          ),
        ),
      );
    }
  }

  try {
    const faces: TopoDS_Face[] = [];
    // Faces that have a curved edge may be given up: the others come last
    const indices = [...regions.keys()].sort(
      (a, b) => Number(isPolygon(outlines[a])) - Number(isPolygon(outlines[b])),
    );

    for (const index of indices) {
      const outline = outlines[index];

      if (failures.size > 0 && isPolygon(outline)) {
        break;
      }
      const face = tryCreateFace(regions[index], outline);

      if (face) {
        faces.push(face);
      } else {
        [regions[index].surface, ...getSurfaces(outline)].forEach((surface) =>
          failures.add(surface),
        );
      }
    }
    return { failures, shell: sew(faces) };
  } finally {
    free();
  }

  /** A line goes to the apex, where the surface is degenerated, and back. */
  function addApex(cone: Surface, loops: Outline['loops']): Outline['loops'] {
    const apex = getOrigin(cone).addScaledVector(
      getAxis(cone),
      -cone.radius / Math.tan(cone.angle),
    );
    return loops.map((loop) => {
      const loopPoints = loop.flatMap(getSidePoints);
      const sweep = getSweep(loopPoints.map((point) => getAngle(cone, point)));
      const boundary = { points: [loopPoints[0], apex], surfaces: [cone] };

      return Math.abs(sweep) > Math.PI
        ? [
            ...loop,
            { boundary, isReversed: false },
            { boundary, isReversed: true },
          ]
        : loop;
    });
  }

  function createFace(
    { isReversed, triangles }: Region,
    { loops, surface }: Outline,
  ): TopoDS_Face | undefined {
    const isWithApex =
      surface.kind === 'cone' &&
      triangles.some((triangle) =>
        getCorners(mesh, triangle).some(
          (point) => getProfilePoint(surface, point)[0] < 10 * tolerance,
        ),
      );
    const face = buildFace(
      surface,
      (isWithApex ? addApex(surface, loops) : loops).map((loop) =>
        loop.map((side) => {
          const edge = getEdge(side.boundary);
          return side.isReversed
            ? register(TopoDS.Edge(edge.Reversed()))
            : edge;
        }),
      ),
      isReversed,
    );

    if (isPolygon({ loops, surface }) || isValid(face, triangles)) {
      return face;
    }
    // The edges may be too far from their curves in the coordinates of the surface
    BRepLib.SameParameter(face, CONFUSION, true);

    return isValid(face, triangles) ? face : undefined;
  }

  function getEdge(boundary: Boundary): TopoDS_Edge {
    const edge =
      edges.get(boundary) ??
      register(
        buildEdge(
          boundary,
          [getVertex(boundary.points[0]), getVertex(boundary.points.at(-1)!)],
          tolerance,
        ),
      );
    edges.set(boundary, edge);

    return edge;
  }

  function getVertex(point: Vector3): TopoDS_Vertex {
    const vertex =
      vertices.get(point) ??
      register(createVertex(point, vertexErrors.get(point) ?? 0));
    vertices.set(point, vertex);

    return vertex;
  }

  function isValid(face: TopoDS_Face, triangles: number[]): boolean {
    const { BRepCheck_Analyzer, BRepGProp, GProp_GProps } = getOC();
    const analyzer = register(new BRepCheck_Analyzer(face, true, false, false));

    if (!analyzer.IsValid()) {
      return false;
    }
    const properties = register(new GProp_GProps());
    BRepGProp.SurfaceProperties(face, properties, false, false);
    const area = triangles.reduce(
      (sum, triangle) => sum + getCross(mesh, triangle).length() / 2,
      0,
    );

    // The rest of the periodic surface may have been taken instead of the region
    return Math.abs(properties.Mass() / area - 1) < 0.25;
  }

  function tryCreateFace(
    region: Region,
    outline: Outline,
  ): TopoDS_Face | undefined {
    try {
      return createFace(region, outline);
    } catch (error) {
      if (error instanceof WebAssembly.Exception) {
        return undefined;
      }
      throw error;
    }
  }
}

function createVertex({ x, y, z }: Vector3, error: number): TopoDS_Vertex {
  const oc = getOC();
  const point = new oc.gp_Pnt(x, y, z);
  // Becomes the tolerance of the vertex
  oc.BRepLib.Precision(Math.max(CONFUSION, 2 * error));
  const maker = new oc.BRepBuilderAPI_MakeVertex(point);
  oc.BRepLib.Precision(CONFUSION);
  const vertex = maker.Vertex();
  maker.delete();
  point.delete();

  return vertex;
}

function getSidePoints({
  boundary: { points },
  isReversed,
}: Outline['loops'][number][number]): Vector3[] {
  return isReversed ? points.toReversed() : points;
}

/** The edges of a flat face follow the curved surfaces around it. */
function getSurfaces({ loops, surface }: Outline): Surface[] {
  return surface.kind === 'plane'
    ? loops.flat().flatMap(({ boundary }) => boundary.surfaces)
    : [surface];
}

function isPolygon(outline: Outline): boolean {
  return getSurfaces(outline).every(({ kind }) => kind === 'plane');
}

function sew(faces: TopoDS_Face[]): TopoDS_Shell {
  const oc = getOC();
  const [register, free] = localGC();
  const builder = register(new oc.TopoDS_Builder());
  const shell = new oc.TopoDS_Shell();

  builder.MakeShell(shell);
  faces.forEach((face) => builder.Add(shell, face));

  try {
    if (oc.BRep_Tool.IsClosed(shell)) {
      return shell;
    }
    // The faces that have a seam come with copies of the edges
    const sewing = register(
      new oc.BRepBuilderAPI_Sewing(1e-5, true, true, true, false),
    );
    sewing.Add(shell);
    sewing.Perform(register(new oc.Message_ProgressRange()));
    const sewn = sewing.SewedShape();

    return sewn.ShapeType() === oc.TopAbs_ShapeEnum.TopAbs_SHELL
      ? oc.TopoDS.Shell(sewn)
      : shell;
  } finally {
    free();
  }
}
