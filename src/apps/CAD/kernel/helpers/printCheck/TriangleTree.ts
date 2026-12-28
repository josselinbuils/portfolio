import { type Point3 } from '../../../types/Feature';

const LEAF_SIZE = 4;

export type RayHit = { distance: number; triangle: number };

/** Finds what a ray goes through without trying all the triangles. */
export class TriangleTree {
  /** Lowest then highest corner of what each node holds. */
  private readonly boxes: Float64Array;
  /** How many triangles a leaf holds, 0 for the other nodes. */
  private readonly counts: Uint32Array;
  private nodeCount = 0;
  private readonly order: Uint32Array;
  /** Position in the order for a leaf. Second child for the other nodes, as the first one comes just after them. */
  private readonly starts: Uint32Array;

  /** Nine coordinates per triangle. */
  constructor(private readonly corners: Float32Array) {
    const count = corners.length / 9;
    this.boxes = new Float64Array(12 * count);
    this.counts = new Uint32Array(2 * count);
    this.order = Uint32Array.from({ length: count }, (_, index) => index);
    this.starts = new Uint32Array(2 * count);

    if (count > 0) {
      this.addNode(0, count);
    }
  }

  /** The direction has a length of 1. */
  castRay(origin: Point3, direction: Point3): RayHit | undefined {
    const { boxes, counts, order, starts } = this;
    const inverse = direction.map((value) => 1 / value);
    const nodes = this.nodeCount > 0 ? [0] : [];
    let distance = Infinity;
    let triangle = -1;

    while (nodes.length > 0) {
      const node = nodes.pop()!;
      let near = 0;
      let far = distance;

      for (let axis = 0; axis < 3; axis++) {
        const position = 6 * node + axis;
        const a = (boxes[position] - origin[axis]) * inverse[axis];
        const b = (boxes[position + 3] - origin[axis]) * inverse[axis];

        // Neither is true along the side of a box, which is not left out
        if (Math.min(a, b) > near) {
          near = Math.min(a, b);
        }
        if (Math.max(a, b) < far) {
          far = Math.max(a, b);
        }
      }
      if (near > far) {
        continue;
      }
      if (counts[node] === 0) {
        nodes.push(starts[node], node + 1);
        continue;
      }
      for (let index = 0; index < counts[node]; index++) {
        const candidate = order[starts[node] + index];
        const hit = this.getDistance(candidate, origin, direction);

        if (hit < distance) {
          distance = hit;
          triangle = candidate;
        }
      }
    }
    return triangle < 0 ? undefined : { distance, triangle };
  }

  private addNode(start: number, end: number): number {
    const { boxes, corners, order } = this;
    const node = this.nodeCount++;
    const centers = [Infinity, Infinity, Infinity, 0, 0, 0].fill(-Infinity, 3);
    boxes.set(centers, 6 * node);

    for (let index = start; index < end; index++) {
      for (let axis = 0; axis < 3; axis++) {
        const position = 9 * order[index] + axis;
        const a = corners[position];
        const b = corners[position + 3];
        const c = corners[position + 6];
        const lowest = 6 * node + axis;
        boxes[lowest] = Math.min(boxes[lowest], a, b, c);
        boxes[lowest + 3] = Math.max(boxes[lowest + 3], a, b, c);
        centers[axis] = Math.min(centers[axis], a + b + c);
        centers[axis + 3] = Math.max(centers[axis + 3], a + b + c);
      }
    }
    const sizes = [0, 1, 2].map((axis) => centers[axis + 3] - centers[axis]);
    const size = Math.max(...sizes);

    if (end - start <= LEAF_SIZE || size === 0) {
      this.counts[node] = end - start;
      this.starts[node] = start;
      return node;
    }
    const axis = sizes.indexOf(size);
    const limit = centers[axis] + size / 2;
    let middle = start;

    for (let index = start; index < end; index++) {
      const triangle = order[index];
      const position = 9 * triangle + axis;

      if (
        corners[position] + corners[position + 3] + corners[position + 6] <=
        limit
      ) {
        order[index] = order[middle];
        order[middle++] = triangle;
      }
    }
    // Two centers can be too close for one of them to be over the limit
    middle = middle === end ? end - 1 : middle;
    this.addNode(start, middle);
    this.starts[node] = this.addNode(middle, end);

    return node;
  }

  /** Infinity when the ray does not go through the triangle. */
  private getDistance(
    triangle: number,
    [ox, oy, oz]: Point3,
    [dx, dy, dz]: Point3,
  ): number {
    const { corners } = this;
    const start = 9 * triangle;
    const ax = corners[start];
    const ay = corners[start + 1];
    const az = corners[start + 2];
    const ux = corners[start + 3] - ax;
    const uy = corners[start + 4] - ay;
    const uz = corners[start + 5] - az;
    const vx = corners[start + 6] - ax;
    const vy = corners[start + 7] - ay;
    const vz = corners[start + 8] - az;
    const px = dy * vz - dz * vy;
    const py = dz * vx - dx * vz;
    const pz = dx * vy - dy * vx;
    const determinant = ux * px + uy * py + uz * pz;

    if (determinant === 0) {
      return Infinity;
    }
    const tx = ox - ax;
    const ty = oy - ay;
    const tz = oz - az;
    const u = (tx * px + ty * py + tz * pz) / determinant;
    const qx = ty * uz - tz * uy;
    const qy = tz * ux - tx * uz;
    const qz = tx * uy - ty * ux;
    const v = (dx * qx + dy * qy + dz * qz) / determinant;
    const distance = (vx * qx + vy * qy + vz * qz) / determinant;

    // Nothing goes between two triangles
    return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && distance > 0
      ? distance
      : Infinity;
  }
}
