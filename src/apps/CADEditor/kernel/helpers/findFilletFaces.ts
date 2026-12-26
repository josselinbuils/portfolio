import {
  type Edge,
  type Face,
  getOC,
  makeVertex,
  measureDistanceBetween,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../types/Feature';
import { add, normalise, subtract } from '../../utils/plane';

/** Where the ball that makes a fillet is, compared with the edge it rounds. */
const MAX_DISTANCE = 3;
const POSITIONS = [0.2, 0.5, 0.8];
const TOLERANCE = 1e-4;

/**
 * Finds the faces that rounded edges, corners included, for each of the edges.
 * A ball that rolls along an edge makes them. The ones that the kernel only
 * approximates, along some curves, are left out: they are too slow to delete.
 */
export function findFilletFaces(
  { faces }: Shape3D,
  edges: Edge[],
  radius: number,
): Face[][] {
  const candidates = faces.flatMap((face) => {
    const centers = getBallCenters(face, radius);
    return centers ? [{ centers, face }] : [];
  });

  return edges.map((edge) =>
    candidates
      .filter(({ centers }) =>
        centers.every((center) => {
          const vertex = makeVertex(center);
          const distance = measureDistanceBetween(vertex, edge);
          vertex.delete();

          return (
            distance > radius + TOLERANCE && distance < MAX_DISTANCE * radius
          );
        }),
      )
      .map(({ face }) => face),
  );
}

/** Returns undefined when the face is not a part of what a ball makes. */
function getBallCenters(face: Face, radius: number): Point3[] | undefined {
  if (face.geomType === 'PLANE') {
    return;
  }
  const { BRepGProp_Face, gp_Pnt, gp_Vec } = getOC();
  const { uMax, uMin, vMax, vMin } = face.UVBounds;
  const properties = new BRepGProp_Face(face.wrapped, false);
  const point = new gp_Pnt();
  const vector = new gp_Vec();
  const samples = POSITIONS.map((u) =>
    POSITIONS.map((v) => {
      properties.Normal(
        uMin + u * (uMax - uMin),
        vMin + v * (vMax - vMin),
        point,
        vector,
      );
      return {
        normal: normalise([vector.X(), vector.Y(), vector.Z()]),
        position: [point.X(), point.Y(), point.Z()] as Point3,
      };
    }),
  );
  [vector, point, properties].forEach((item) => item.delete());

  // Its sections are arcs of the ball, in one of the directions of the surface
  return [-radius, radius]
    .flatMap((distance) => {
      const centers = samples.map((row) =>
        row.map(({ normal, position }) => add(position, normal, distance)),
      );
      return [
        centers,
        POSITIONS.map((_, index) => centers.map((row) => row[index])),
      ];
    })
    .find((rows) =>
      rows.every((row) =>
        row.every(
          (center) => Math.hypot(...subtract(center, row[0])) < TOLERANCE,
        ),
      ),
    )
    ?.map(([center]) => center);
}
