import type { TopoDS_Shape } from 'replicad-opencascadejs';

import { type AnyShape, BoundingBox, getOC } from 'replicad';

import { type Point3 } from '../../types/Feature';
import { type BodyMesh } from '../../types/Model';
import { add, dot, subtract } from '../../utils/plane';
import { explore } from './explore';
import { getKnots } from './getExactEdge';
import { getHashCode } from './getHashCode';
import { getPlane } from './getPlane';
import { meshFaces } from './meshFaces';

const ANGULAR_TOLERANCE = 0.12;

/** The solids as they are in the files, which can have thousands of curved faces. */
export const importedShapes = new WeakSet<AnyShape>();

/** The ones that were already made. */
export const meshes = new WeakMap<AnyShape, BodyMesh>();

export function meshShape(shape: AnyShape): BodyMesh {
  const existingMesh = meshes.get(shape);

  if (existingMesh) {
    return existingMesh;
  }

  const {
    mesh: { faceGroups, normals, triangles, vertices },
    options,
  } = meshFaces(shape, {
    angularTolerance: ANGULAR_TOLERANCE,
    tolerance: Math.max(getSize(shape), 1) / 1000,
  });
  const { edgeGroups, lines } = shape.meshEdges(options);
  const seams = getSeams(shape);
  const exactEdges = getShapesByHashCode(shape, 'TopAbs_EDGE');
  const visibleLines: number[] = [];
  const edges = edgeGroups
    .filter(({ count, edgeId }) => count > 0 && !seams.has(edgeId))
    .map(({ count, edgeId, start }) => {
      // A line has a single segment
      const knots = count > 2 ? getKnots(exactEdges.get(edgeId)!) : undefined;
      const edge = {
        center: getLineCenter(lines, start, count),
        count,
        hashCode: edgeId,
        ...(knots && { knots }),
        start: visibleLines.length / 3,
      };
      visibleLines.push(...lines.slice(start * 3, (start + count) * 3));
      return edge;
    });
  const edgeIndices = new Map(
    edges.map(({ hashCode }, index) => [hashCode, index]),
  );
  const faces = getShapesByHashCode(shape, 'TopAbs_FACE');

  const mesh: BodyMesh = {
    edges,
    faces: faceGroups.map(({ count, faceId, start }) => ({
      ...getFacePlane(
        faces.get(faceId)!,
        vertices,
        normals,
        triangles.slice(start, start + count),
      ),
      count,
      edges: [...explore(faces.get(faceId)!, 'TopAbs_EDGE')].flatMap(
        (edge) => edgeIndices.get(getHashCode(edge)) ?? [],
      ),
      hashCode: faceId,
      start,
    })),
    lines: new Float32Array(visibleLines),
    normals: new Float32Array(normals),
    triangles: new Uint32Array(triangles),
    vertices: new Float32Array(vertices),
  };
  meshes.set(shape, mesh);

  return mesh;
}

/**
 * The normal is left out when the face is not planar. The mesh is not precise
 * enough for what is drawn on the face to start exactly on it.
 */
function getFacePlane(
  face: TopoDS_Shape,
  vertices: number[],
  normals: number[],
  indices: number[],
): { center: Point3; normal?: Point3 } {
  const center: Point3 = [0, 0, 0];

  for (const index of indices) {
    getPoint(vertices, index).forEach((value, axis) => {
      center[axis] += value / indices.length;
    });
  }

  const normal = getPoint(normals, indices[0]);
  const isPlanar = indices.every(
    (index) => dot(getPoint(normals, index), normal) > 1 - 1e-6,
  );
  if (!isPlanar) {
    return { center };
  }
  const plane = getPlane(face);

  if (!plane) {
    return { center, normal };
  }
  const direction = Math.sign(dot(plane.normal, normal));
  const distance = dot(subtract(plane.origin, center), plane.normal);

  return {
    center: add(center, plane.normal, distance),
    normal: plane.normal.map((value) => value * direction) as Point3,
  };
}

function getLineCenter(lines: number[], start: number, count: number): Point3 {
  const segment = start + 2 * Math.floor(count / 4);
  const from = getPoint(lines, segment);
  const to = getPoint(lines, segment + 1);

  return from.map((value, axis) => (value + to[axis]) / 2) as Point3;
}

function getPoint(values: number[], index: number): Point3 {
  return values.slice(index * 3, index * 3 + 3) as Point3;
}

/** Edges where a face closes on itself, like the line along a cylinder. */
function getSeams(shape: AnyShape): Set<number> {
  const { BRep_Tool, TopoDS } = getOC();
  const seams = new Set<number>();

  for (const face of explore(shape.wrapped, 'TopAbs_FACE')) {
    for (const edge of explore(face, 'TopAbs_EDGE')) {
      if (BRep_Tool.IsClosed(TopoDS.Edge(edge), TopoDS.Face(face))) {
        seams.add(getHashCode(edge));
      }
    }
  }
  return seams;
}

function getShapesByHashCode(
  shape: AnyShape,
  type: Parameters<typeof explore>[1],
): Map<number, TopoDS_Shape> {
  return new Map(
    [...explore(shape.wrapped, type)].map((item) => [getHashCode(item), item]),
  );
}

/** The exact size of curved faces takes as long as their mesh, for a hardly better one. */
function getSize(shape: AnyShape): number {
  const isImported = importedShapes.has(shape);
  const box = isImported ? new BoundingBox() : shape.boundingBox;

  if (isImported) {
    getOC().BRepBndLib.Add(shape.wrapped, box.wrapped, false);
  }
  return Math.max(box.depth, box.height, box.width);
}
