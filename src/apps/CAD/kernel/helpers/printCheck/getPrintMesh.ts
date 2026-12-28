import { type Point3 } from '../../../types/Feature';
import { type BodyMesh } from '../../../types/Model';
import { TriangleTree } from './TriangleTree';

/** Steps along the longest side of a mesh. The points in a same one are the same. */
const STEP_COUNT = 2 ** 17 - 2;

/** Triangles of a body, with what is needed to go from one to another. */
export type PrintMesh = {
  areas: Float32Array;
  /** Nine coordinates per triangle. */
  corners: Float32Array;
  /** The triangle on the other side of each edge, or -1. The first edge ends at the second corner. */
  neighbors: Int32Array;
  /** Towards the outside. */
  normals: Float32Array;
  tree: TriangleTree;
};

const printMeshes = new WeakMap<BodyMesh, PrintMesh>();

export function getPoint(values: Float32Array, index: number): Point3 {
  return [values[3 * index], values[3 * index + 1], values[3 * index + 2]];
}

export function getPrintMesh(mesh: BodyMesh): PrintMesh {
  const printMesh = printMeshes.get(mesh) ?? createPrintMesh(mesh);
  printMeshes.set(mesh, printMesh);

  return printMesh;
}

function createPrintMesh({ triangles, vertices }: BodyMesh): PrintMesh {
  const count = triangles.length / 3;
  const areas = new Float32Array(count);
  const corners = new Float32Array(9 * count);
  const normals = new Float32Array(3 * count);

  for (let index = 0; index < triangles.length; index++) {
    const start = 3 * triangles[index];
    corners[3 * index] = vertices[start];
    corners[3 * index + 1] = vertices[start + 1];
    corners[3 * index + 2] = vertices[start + 2];
  }
  for (let triangle = 0; triangle < count; triangle++) {
    const start = 9 * triangle;
    const ux = corners[start + 3] - corners[start];
    const uy = corners[start + 4] - corners[start + 1];
    const uz = corners[start + 5] - corners[start + 2];
    const vx = corners[start + 6] - corners[start];
    const vy = corners[start + 7] - corners[start + 1];
    const vz = corners[start + 8] - corners[start + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    const length = Math.hypot(x, y, z);

    areas[triangle] = length / 2;
    normals.set(
      length > 0 ? [x / length, y / length, z / length] : [0, 0, 0],
      3 * triangle,
    );
  }
  return {
    areas,
    corners,
    neighbors: findNeighbors(triangles, vertices),
    normals,
    tree: new TriangleTree(corners),
  };
}

/** Each face of a body has its own points, so the ones at the same place are merged. */
function findNeighbors(
  triangles: Uint32Array,
  vertices: Float32Array,
): Int32Array {
  const lowest = [Infinity, Infinity, Infinity];
  const highest = [-Infinity, -Infinity, -Infinity];
  vertices.forEach((value, index) => {
    lowest[index % 3] = Math.min(lowest[index % 3], value);
    highest[index % 3] = Math.max(highest[index % 3], value);
  });
  const step =
    Math.max(...highest.map((value, axis) => value - lowest[axis])) /
    STEP_COUNT;
  const pointIndices = new Map<number, number>();
  const points = new Uint32Array(vertices.length / 3);

  for (let index = 0; index < points.length; index++) {
    const key = getPoint(vertices, index).reduce(
      (sum, value, axis) =>
        sum * 2 ** 17 + Math.round((value - lowest[axis]) / step),
      0,
    );
    points[index] = pointIndices.get(key) ?? index;
    pointIndices.set(key, points[index]);
  }
  const edges = new Map<number, number>();
  const neighbors = new Int32Array(triangles.length).fill(-1);

  for (let edge = 0; edge < triangles.length; edge++) {
    const from = points[triangles[edge]];
    const to = points[triangles[edge % 3 === 2 ? edge - 2 : edge + 1]];
    const key = Math.min(from, to) * points.length + Math.max(from, to);
    const other = edges.get(key);

    if (other === undefined) {
      edges.set(key, edge);
    } else {
      neighbors[edge] = Math.floor(other / 3);
      neighbors[other] = Math.floor(edge / 3);
    }
  }
  return neighbors;
}
