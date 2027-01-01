import {
  BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';

import { createRandom } from '@/apps/shared/utils/createRandom';

import { BARRIER_OFFSET, CIRCUIT } from '../engine/circuit';
import { drawTexture } from './drawTexture';
import { getHeight } from './getHeight';

const COUNT = 1400;
/** The balls of leaves of a tree: how many cards they have, where they are, and how large. */
const LOBES: [number, [number, number, number], number][] = [
  [20, [0, 0.1, 0], 0.95],
  [10, [0.72, -0.25, 0.2], 0.62],
  [10, [-0.6, -0.1, 0.5], 0.66],
  [10, [-0.15, -0.35, -0.72], 0.6],
  [9, [0.15, 0.8, -0.1], 0.6],
];
/** In metres. */
const SQUARE = 110;
/** Around the garage and the line, in metres. */
const CLEARING = { halfDepth: 30, halfWidth: 42, x: -2, z: -28 };

/** Round trees and poplars in the fields, the same ones in all the races. */
export function createTrees(): Group {
  const random = createRandom(23);
  const crown = createCrown(random);
  const foliage = new MeshStandardMaterial({
    alphaTest: 0.4,
    map: drawLeaves(random),
    roughness: 0.95,
    vertexColors: true,
  });
  const trunk = new ConeGeometry(0.3, 6, 7).translate(0, 2.8, 0);
  const wood = new MeshStandardMaterial({ color: '#4f4234', roughness: 1 });
  const trees = new Group();
  const tree = new Object3D();
  const color = new Color();

  // By squares, to only draw the ones in front of the camera
  for (const places of Map.groupBy(
    findPlaces(random),
    ({ x, z }) => `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`,
  ).values()) {
    const crowns = new InstancedMesh(crown, foliage, places.length);
    const trunks = new InstancedMesh(trunk, wood, places.length);

    places.forEach(({ x, z }, index) => {
      const isPoplar = Math.sin(x / 37) * Math.cos(z / 29) > 0.45;
      const size = 0.85 + 0.75 * random();
      const width = isPoplar ? 0.52 * size : size;

      // The poplars have leaves almost down to the ground
      tree.position.set(x, getHeight(x, z) - (isPoplar ? 2.8 * size : 0.1), z);
      tree.rotation.y = 2 * Math.PI * random();
      tree.scale.set(width, isPoplar ? 1.6 * size : size, width);
      tree.updateMatrix();
      crowns.setMatrixAt(index, tree.matrix);
      trunks.setMatrixAt(index, tree.matrix);
      color.setHSL(
        0.16 + 0.08 * random(),
        0.34 + 0.16 * random(),
        0.34 + 0.16 * random(),
      );
      crowns.setColorAt(index, color);
    });
    crowns.castShadow = true;
    trunks.castShadow = true;
    trees.add(crowns, trunks);
  }
  return trees;
}

/** Small pictures of leaves all over a few balls, which catch the light as a whole. */
function createCrown(random: () => number): BufferGeometry {
  const colors: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  const positions: number[] = [];
  const uvs: number[] = [];

  for (const [cardCount, place, radius] of LOBES) {
    const lobe = new Vector3(...place);

    for (let card = 0; card < cardCount; card++) {
      const height = 1 - (2 * (card + 0.5)) / cardCount;
      const angle = card * 2.39996 + radius;
      const side = Math.sqrt(1 - height ** 2);
      const out = new Vector3(
        side * Math.cos(angle),
        height,
        side * Math.sin(angle),
      );
      const center = out
        .clone()
        .multiplyScalar(radius * (0.6 + 0.35 * random()))
        .add(lobe);
      const across = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5)
        .cross(out)
        .normalize();
      const up = across.clone().cross(out);
      const size = radius * (0.62 + 0.2 * random());
      const shade = 0.62 + 0.3 * center.y + 0.12 * random();
      const first = positions.length / 3;

      for (const [left, top] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const corner = center
          .clone()
          .addScaledVector(across, left * size)
          .addScaledVector(up, top * size);
        const normal = corner.clone().normalize().add(out).normalize();

        positions.push(2.6 * corner.x, 5.4 + 2.7 * corner.y, 2.6 * corner.z);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push((left + 1) / 2, (top + 1) / 2);
        colors.push(shade, shade, shade);
      }
      // Both sides have the same normals, unlike with a material that shows both
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      indices.push(first + 2, first + 1, first, first + 3, first + 2, first);
    }
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new Float32BufferAttribute(normals, 3))
    .setAttribute('uv', new Float32BufferAttribute(uvs, 2))
    .setAttribute('color', new Float32BufferAttribute(colors, 3))
    .setIndex(indices);
}

function drawLeaves(random: () => number) {
  const size = 256;

  return drawTexture(size, size, (context) => {
    const leafCount = 150;

    // The ones in front get more light
    for (let leaf = 0; leaf < leafCount; leaf++) {
      const angle = 2 * Math.PI * random();
      const radius = 0.4 * size * Math.sqrt(random());
      const light = 105 + 110 * (leaf / leafCount) + 40 * random();

      context.fillStyle = `rgb(${light} ${light} ${light * 0.8})`;
      context.beginPath();
      context.ellipse(
        size / 2 + radius * Math.cos(angle),
        size / 2 + radius * Math.sin(angle),
        11 + 9 * random(),
        5 + 4 * random(),
        Math.PI * random(),
        0,
        2 * Math.PI,
      );
      context.fill();
    }
  });
}

/** In groves, further than the barriers. */
function findPlaces(random: () => number): { x: number; z: number }[] {
  const places: { x: number; z: number }[] = [];

  while (places.length < COUNT) {
    const x = -50 + 900 * (random() - 0.5);
    const z = 125 + 760 * (random() - 0.5);
    const density =
      Math.sin(x / 41 + 1.7) * Math.cos(z / 36) + 0.5 * Math.sin((x - z) / 23);
    const isInClearing =
      Math.abs(x - CLEARING.x) < CLEARING.halfWidth &&
      Math.abs(z - CLEARING.z) < CLEARING.halfDepth;
    const gap = Math.min(
      ...CIRCUIT.steps.map((step) => Math.hypot(step.x - x, step.z - z)),
    );

    if (
      !isInClearing &&
      gap > BARRIER_OFFSET + 4 &&
      density + 0.9 * random() > (gap > 90 ? 0.1 : 0.55)
    ) {
      places.push({ x, z });
    }
  }
  return places;
}
