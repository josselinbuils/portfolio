import {
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshPhysicalMaterial,
  PlaneGeometry,
} from 'three';

import { createWood } from './createWood';
import { type Studio } from './studios';

const BACK = -95;
const BEND_RADIUS = 45;
const BEND_STEPS = 24;
const FRONT = 400;
const HEIGHT = 260;
const HALF_WIDTH = 400;
/** Of the picture of the wood. */
const WOOD_SIZE = 80;

/** Goes up behind the model, without any edge. */
export function createFloor({
  color,
  isWood,
  roughness,
}: NonNullable<Studio['floor']>): Mesh<PlaneGeometry, MeshPhysicalMaterial> {
  const bendLength = (BEND_RADIUS * Math.PI) / 2;
  // Depth, height, and distance along the floor
  const profile = [
    [FRONT, 0, 0],
    ...Array.from({ length: BEND_STEPS + 1 }, (_, step) => {
      const ratio = step / BEND_STEPS;
      const angle = (ratio * Math.PI) / 2;

      return [
        BACK + BEND_RADIUS * (1 - Math.sin(angle)),
        BEND_RADIUS * (1 - Math.cos(angle)),
        FRONT - BACK - BEND_RADIUS + ratio * bendLength,
      ];
    }),
    [BACK, HEIGHT, FRONT - BACK - 2 * BEND_RADIUS + bendLength + HEIGHT],
  ];
  const geometry = new PlaneGeometry(1, 1, 1, profile.length - 1);
  const sides = [HALF_WIDTH, -HALF_WIDTH];

  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      profile.flatMap(([z, y]) => sides.flatMap((x) => [x, y, z])),
      3,
    ),
  );
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      profile.flatMap(([, , length]) =>
        sides.flatMap((x) => [x / WOOD_SIZE, length / WOOD_SIZE]),
      ),
      2,
    ),
  );
  geometry.computeVertexNormals();

  const floor = new Mesh(
    geometry,
    new MeshPhysicalMaterial({
      color,
      map: isWood ? createWood() : null,
      roughness,
      side: DoubleSide,
    }),
  );
  floor.receiveShadow = true;

  return floor;
}
