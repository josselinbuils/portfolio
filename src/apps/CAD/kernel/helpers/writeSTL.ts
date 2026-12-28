import { cross, normalise, subtract } from '../../utils/plane';
import { type ClosedMesh } from './closedMesh/getClosedMesh';

const HEADER_SIZE = 80;
const TRIANGLE_SIZE = 50;

/** The file has the triangles of all the bodies, one after the other. */
export function writeSTL(meshes: ClosedMesh[]): Blob {
  const triangles = meshes.flatMap((mesh) =>
    mesh.triangles.map((triangle) =>
      triangle.map((index) => mesh.points[index]),
    ),
  );
  const start = HEADER_SIZE + 4;
  const view = new DataView(
    new ArrayBuffer(start + triangles.length * TRIANGLE_SIZE),
  );
  view.setUint32(HEADER_SIZE, triangles.length, true);

  triangles.forEach(([a, b, c], index) => {
    // The points of the thinnest triangles can be on a line
    const normal = normalise(cross(subtract(b, a), subtract(c, a))).map(
      (value) => value || 0,
    );

    [normal, a, b, c].flat().forEach((value, position) => {
      view.setFloat32(
        start + index * TRIANGLE_SIZE + position * 4,
        value,
        true,
      );
    });
  });
  return new Blob([view.buffer], { type: 'model/stl' });
}
