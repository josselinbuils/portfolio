import {
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';

import { createRandom } from '@/apps/shared/utils/createRandom';

import { ROAD_HALF_WIDTH } from '../engine/circuit';
import { createRibbon } from './createRibbon';
import { drawTexture } from './drawTexture';
import { findTurns } from './findTurns';
import { getHeight } from './getHeight';

const GRASS = ['#a3a955', '#d0bb6c', '#7f9144'].map(
  (color) => new Color(color),
);
/** How tight a turn has to be to get kerbs, in metres. */
const KERB_RADIUS = 60;
const KERB_LENGTH = 1.6;
const SIZE = 1500;

/** The fields, and the road on them. */
export function createGround(): Group {
  const ground = new Group();
  ground.add(createFields(), createRoad(), ...createKerbs());

  return ground;
}

function createFields(): Mesh {
  const geometry = new PlaneGeometry(SIZE, SIZE, 200, 200);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(-50, 0, 125);

  const { position, uv } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const color = new Color();

  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const dryness =
      0.5 + 0.5 * Math.sin(x / 23 + 2 * Math.sin(z / 31)) * Math.cos(z / 27);
    const shade = 0.5 + 0.5 * Math.sin(x / 61 - z / 47);

    position.setY(index, getHeight(x, z));
    uv.setXY(index, x / 4, z / 4);
    color
      .copy(GRASS[0])
      .lerp(GRASS[1], 0.75 * dryness)
      .lerp(GRASS[2], 0.55 * shade)
      .toArray(colors, 3 * index);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const random = createRandom(7);
  const map = drawTexture(512, 512, (context) => {
    context.fillStyle = '#c4c4c4';
    context.fillRect(0, 0, 512, 512);

    for (let blade = 0; blade < 22000; blade++) {
      const light = 90 + 165 * random();
      const x = 512 * random();
      const y = 512 * random();
      context.strokeStyle = `rgb(${light} ${light} ${light * 0.86} / 60%)`;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 8 * (random() - 0.5), y - 5 - 12 * random());
      context.stroke();
    }
  });
  const fields = new Mesh(
    geometry,
    new MeshStandardMaterial({ map, roughness: 1, vertexColors: true }),
  );
  fields.receiveShadow = true;

  return fields;
}

/** On both sides of the tight turns. */
function createKerbs(): Mesh[] {
  const red = new Color('#a3161c');
  const white = new Color('#e9dfc8');
  const material = new MeshStandardMaterial({
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    roughness: 0.7,
    vertexColors: true,
  });

  return findTurns(KERB_RADIUS).flatMap(({ end, start }) =>
    [-1, 1].map((side) => {
      const kerb = new Mesh(
        createRibbon({
          getColor: (distance) =>
            Math.floor((distance - start) / KERB_LENGTH) % 2 ? red : white,
          offsets: [
            [side * (ROAD_HALF_WIDTH - 0.1), 0.04],
            [side * (ROAD_HALF_WIDTH + 0.3), 0.1],
            [side * (ROAD_HALF_WIDTH + 0.75), 0.03],
          ],
          range: [start, end],
          stride: KERB_LENGTH,
        }),
        material,
      );
      kerb.receiveShadow = true;

      return kerb;
    }),
  );
}

function createRoad(): Mesh {
  const random = createRandom(11);
  const width = 1024;
  const height = 2048;
  const pixels = width / (2 * ROAD_HALF_WIDTH);
  const map = drawTexture(width, height, (context) => {
    context.fillStyle = '#6a6762';
    context.fillRect(0, 0, width, height);

    for (let stone = 0; stone < 220000; stone++) {
      const light = 50 + 130 * random();
      context.fillStyle = `rgb(${light} ${light * 0.97} ${light * 0.92} / 45%)`;
      context.fillRect(width * random(), height * random(), 1.6, 1.6);
    }
    // Where the wheels go
    for (const center of [0.33, 0.67]) {
      const dark = context.createLinearGradient(
        (center - 0.13) * width,
        0,
        (center + 0.13) * width,
        0,
      );
      dark.addColorStop(0, 'rgb(20 18 16 / 0%)');
      dark.addColorStop(0.5, 'rgb(20 18 16 / 22%)');
      dark.addColorStop(1, 'rgb(20 18 16 / 0%)');
      context.fillStyle = dark;
      context.fillRect(0, 0, width, height);
    }
    context.fillStyle = '#d9d4c6';
    context.fillRect(0.25 * pixels, 0, 0.16 * pixels, height);
    context.fillRect(width - 0.41 * pixels, 0, 0.16 * pixels, height);
  });
  const road = new Mesh(
    createRibbon({
      offsets: [-1, -0.5, 0, 0.5, 1].map((ratio) => [
        ratio * ROAD_HALF_WIDTH,
        0.04,
      ]),
      textureLength: 4 * ROAD_HALF_WIDTH,
    }),
    new MeshStandardMaterial({
      map,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      roughness: 0.86,
    }),
  );
  road.receiveShadow = true;

  return road;
}
