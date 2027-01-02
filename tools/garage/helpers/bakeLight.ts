import { BufferGeometry, DoubleSide, MathUtils, Ray, Vector3 } from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { SHADE_SIZE } from '@/apps/Garage/vehicles';

import { type Part } from './createParts';
import { isClear } from './materials';

/** In metres. */
const CELL = 0.02;
/** What is known of the floor, centered on the vehicle, in cells. */
export const FLOOR = {
  height: Math.round(SHADE_SIZE[1] / CELL),
  width: Math.round(SHADE_SIZE[0] / CELL),
};
const FLOOR_RAYS = createDirections(160);
const UP = new Vector3(0, 1, 0);
const VERTEX_RAYS = createDirections(40);

/**
 * Stores the part of the light of the garage that gets to each vertex, in the
 * alpha of its color.
 */
export function bakeLight(parts: Part[], floor: Float32Array): void {
  const tree = createTree(parts);

  parts
    .filter(isOpaque)
    .forEach(({ geometry }) => bakeGeometry(geometry, tree, floor));
}

/** Spread evenly over a sphere. Added to a normal, they spread like the light that a surface gets. */
export function createDirections(count: number): Vector3[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  return Array.from({ length: count }, (_, index) =>
    new Vector3().setFromSphericalCoords(
      1,
      Math.acos(1 - (2 * index + 1) / count),
      index * goldenAngle,
    ),
  );
}

/** Of all that stops the light. */
export function createTree(parts: Part[]): MeshBVH {
  return new MeshBVH(
    mergeGeometries(
      parts
        .filter(isOpaque)
        .map(({ geometry: { attributes, index } }) =>
          new BufferGeometry()
            .setAttribute('position', attributes.position)
            .setIndex(index),
        ),
    ),
    // Slower to make, faster to use
    { strategy: SAH },
  );
}

/** The part of the light of the garage that gets to each cell of the floor. */
export function getFloorLight(parts: Part[]): Float32Array {
  const { height, width } = FLOOR;
  const tree = createTree(parts);
  const ray = new Ray();

  return Float32Array.from({ length: height * width }, (_, index) => {
    ray.origin.set(
      ((index % width) + 0.5 - width / 2) * CELL,
      0.0005,
      (Math.floor(index / width) + 0.5 - height / 2) * CELL,
    );
    const freeRays = FLOOR_RAYS.filter((direction) => {
      ray.direction.copy(direction).add(UP).normalize();
      return !tree.raycastFirst(ray, DoubleSide);
    });
    return freeRays.length / FLOOR_RAYS.length;
  });
}

function bakeGeometry(
  geometry: BufferGeometry,
  tree: MeshBVH,
  floor: Float32Array,
): void {
  const { color, normal: normals, position } = geometry.attributes;
  const index = geometry.index!;
  const corners = Array.from({ length: position.count }, () => [] as number[]);
  const normal = new Vector3();
  const ray = new Ray();
  const end = new Vector3();
  const start = new Vector3();
  const vertexPosition = new Vector3();

  for (let corner = 0; corner < index.count; corner++) {
    corners[index.getX(corner)].push(corner);
  }
  corners.forEach((vertexCorners, vertex) => {
    let light = 0;

    normal.fromBufferAttribute(normals, vertex);
    vertexPosition.fromBufferAttribute(position, vertex);

    VERTEX_RAYS.forEach((direction, rayIndex) => {
      const corner = vertexCorners[rayIndex % vertexCorners.length];
      const triangle = corner - (corner % 3);

      // From all around in its triangles: a corner would otherwise darken a whole panel
      start.fromBufferAttribute(
        position,
        index.getX(triangle + ((corner + 1) % 3)),
      );
      end.fromBufferAttribute(
        position,
        index.getX(triangle + ((corner + 2) % 3)),
      );
      ray.origin
        .lerpVectors(start, end, Math.random())
        .lerp(vertexPosition, 1 - Math.random() / 2)
        .addScaledVector(normal, 0.0015);
      ray.direction.copy(direction).add(normal).normalize();
      light += getLight(ray, tree, floor);
    });
    color.setW(vertex, light / VERTEX_RAYS.length);
  });
}

/** What comes from the vehicle is much darker than what comes from the garage. */
function getLight(ray: Ray, tree: MeshBVH, floor: Float32Array): number {
  const { direction, origin } = ray;

  if (tree.raycastFirst(ray, DoubleSide)) {
    return 0.1;
  }
  if (direction.y > -0.02) {
    return 1;
  }
  const { height, width } = FLOOR;
  const distance = -origin.y / direction.y;
  const column = Math.floor(
    (origin.x + distance * direction.x) / CELL + width / 2,
  );
  const row = Math.floor(
    (origin.z + distance * direction.z) / CELL + height / 2,
  );
  const isNear = column >= 0 && column < width && row >= 0 && row < height;

  return MathUtils.lerp(0.15, 0.9, isNear ? floor[row * width + column] : 1);
}

function isOpaque({ material }: Part): boolean {
  return !isClear(material);
}
