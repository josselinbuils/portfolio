import { makeVertex, type Shape3D } from 'replicad';

import { type Point3 } from '../../types/Feature';
import { add, subtract } from '../../utils/plane';
import { type Move } from './assemble';
import { explore } from './explore';
import { getHashCode } from './getHashCode';
import { meshes } from './meshShape';

type Transform = Record<'place' | 'turn', (point: Point3) => Point3>;

/**
 * Moves or scales the mesh of a body with it, if there is one. Meshing its copy again
 * would take too long to follow the pointer.
 */
export function moveMesh(body: Shape3D, copy: Shape3D, move: Move): void {
  const mesh = meshes.get(body);

  if (!mesh) {
    return;
  }
  const { place, turn } = getTransform(move);
  const edgeCodes = pairHashCodes(body, copy, 'TopAbs_EDGE');
  const faceCodes = pairHashCodes(body, copy, 'TopAbs_FACE');

  meshes.set(copy, {
    edges: mesh.edges.map((edge) => ({
      ...edge,
      center: place(edge.center),
      hashCode: edgeCodes.get(edge.hashCode)!,
      ...(edge.knots && { knots: edge.knots.map(place) }),
    })),
    faces: mesh.faces.map((face) => ({
      ...face,
      center: place(face.center),
      hashCode: faceCodes.get(face.hashCode)!,
      ...(face.normal && { normal: turn(face.normal) }),
    })),
    lines: mapPoints(mesh.lines, place),
    normals: mapPoints(mesh.normals, turn),
    triangles: mesh.triangles,
    vertices: mapPoints(mesh.vertices, place),
  });
}

/** Read from what becomes of the origin and of the axes. */
function getTransform(move: Move): Transform {
  const [origin, ...ends] = (
    [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] satisfies Point3[]
  ).map((point) => {
    const vertex = makeVertex(point);
    const movedVertex = move(vertex);
    const position = movedVertex.asTuple();
    vertex.delete();
    movedVertex.delete();

    return position;
  });
  const [x, y, z] = ends.map((end) => subtract(end, origin));
  const factor = Math.hypot(...x);
  const transform = (point: Point3): Point3 => [
    x[0] * point[0] + y[0] * point[1] + z[0] * point[2],
    x[1] * point[0] + y[1] * point[1] + z[1] * point[2],
    x[2] * point[0] + y[2] * point[1] + z[2] * point[2],
  ];

  return {
    place: (point) => add(origin, transform(point)),
    turn: (normal) =>
      transform(normal).map((value) => value / factor) as Point3,
  };
}

function mapPoints(
  values: Float32Array,
  change: (point: Point3) => Point3,
): Float32Array {
  const result = new Float32Array(values.length);

  for (let index = 0; index < values.length; index += 3) {
    result.set(
      change([values[index], values[index + 1], values[index + 2]]),
      index,
    );
  }
  return result;
}

/** The kernel lists the parts of a copy in the same order. */
function pairHashCodes(
  body: Shape3D,
  copy: Shape3D,
  type: Parameters<typeof explore>[1],
): Map<number, number> {
  const [codes, copyCodes] = [body, copy].map(({ wrapped }) =>
    [...explore(wrapped, type)].map(getHashCode),
  );
  return new Map(codes.map((code, index) => [code, copyCodes[index]]));
}
