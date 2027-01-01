import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TextureLoader,
} from 'three';

import { createRandom } from '@/apps/shared/utils/createRandom';

import wallUrl from '../../../assets/wall.webp';
import { CIRCUIT, ROAD_HALF_WIDTH } from '../engine/circuit';
import { createRibbon } from './createRibbon';
import { drawTexture } from './drawTexture';
import { getHeight } from './getHeight';

const CREAM = '#f3e9d2';
const RED = '#a3161c';

/** Covered by their texture, in metres. */
const BRICKS = { height: 1.3, width: 2.4 };
const GARAGE = { depth: 10, height: 5, roof: 2.4, width: 17, x: 0, z: -24 };
const DOOR = { height: 3.9, left: -6.4, width: 8.4 };
const GATE = { bottom: 5, halfWidth: 7.2, height: 1.5 };

/** The line, the gate over it, and the garage of the vehicles. */
export function createStart(): Group {
  const start = new Group();
  start.add(createLine(), createGate(), createGarage());

  return start;
}

function createGarage(): Group {
  const { depth, height, roof, width, x, z } = GARAGE;
  const random = createRandom(5);
  const bricks = drawTexture(512, 512, (context) => {
    context.fillStyle = '#8f8a83';
    context.fillRect(0, 0, 512, 512);

    for (let row = 0; row < 16; row++) {
      for (let column = -1; column < 8; column++) {
        context.fillStyle = `hsl(${10 + 9 * random()} ${34 + 14 * random()}% ${30 + 13 * random()}%)`;
        context.fillRect(
          (column + (row % 2) / 2) * 64 + 2,
          row * 32 + 2,
          60,
          28,
        );
      }
    }
  });
  const brick = new MeshStandardMaterial({ map: bricks, roughness: 0.95 });
  const trim = new MeshStandardMaterial({ color: CREAM, roughness: 0.8 });
  const tiles = new MeshStandardMaterial({ color: '#5b3a2c', roughness: 0.9 });
  const gable = new Shape();
  gable.moveTo(-width / 2, 0);
  gable.lineTo(width / 2, 0);
  gable.lineTo(width / 2, height);
  gable.lineTo(0, height + roof);
  gable.lineTo(-width / 2, height);

  const door = new Shape();
  door.moveTo(DOOR.left, 0.02);
  door.lineTo(DOOR.left + DOOR.width, 0.02);
  door.lineTo(DOOR.left + DOOR.width, DOOR.height);
  door.lineTo(DOOR.left, DOOR.height);
  gable.holes.push(door);

  const wallGeometry = new ShapeGeometry(gable);
  const { position, uv } = wallGeometry.attributes;

  for (let index = 0; index < uv.count; index++) {
    uv.setXY(
      index,
      position.getX(index) / BRICKS.width,
      position.getY(index) / BRICKS.height,
    );
  }
  const wall = new Mesh(wallGeometry, brick);
  const boxGeometry = new BoxGeometry(width, height, depth - 0.1);
  const boxUv = boxGeometry.attributes.uv;

  for (let index = 0; index < boxUv.count; index++) {
    boxUv.setXY(
      index,
      (boxUv.getX(index) * depth) / BRICKS.width,
      (boxUv.getY(index) * height) / BRICKS.height,
    );
  }
  const box = new Mesh(boxGeometry, brick);
  // Seen through the door, which is as deep as the picture itself
  const picture = new TextureLoader().load(wallUrl);
  picture.colorSpace = SRGBColorSpace;
  picture.repeat.set(0.72, 0.52);
  picture.offset.set(0.14, 0.14);

  const inside = new Mesh(
    new PlaneGeometry(DOOR.width, DOOR.height),
    new MeshBasicMaterial({ color: '#cfc6b8', map: picture }),
  );
  const sign = new Mesh(
    new PlaneGeometry(7.4, 1.25),
    new MeshStandardMaterial({
      map: drawSign('GARAGE', 1024, 176),
      roughness: 0.6,
    }),
  );
  const garage = new Group();

  box.position.set(0, height / 2, -depth / 2 - 0.1);
  wall.position.z = 0.02;
  inside.position.set(DOOR.left + DOOR.width / 2, DOOR.height / 2, -0.04);
  sign.position.set(DOOR.left + DOOR.width / 2, 5.2, 0.08);
  garage.add(wall, box, inside, sign);

  const addBox = (
    size: [number, number, number],
    at: [number, number, number],
    material: MeshStandardMaterial,
    turn = 0,
  ) => {
    const mesh = new Mesh(new BoxGeometry(...size), material);
    mesh.position.set(...at);
    mesh.rotation.z = turn;
    garage.add(mesh);
  };
  const slope = Math.atan2(roof, width / 2);
  const roofWidth = Math.hypot(roof, width / 2) + 0.7;

  for (const side of [-1, 1]) {
    addBox(
      [roofWidth, 0.18, depth + 1.2],
      [side * (width / 4 + 0.2), height + roof / 2 + 0.02, -depth / 2],
      tiles,
      -side * slope,
    );
    addBox(
      [0.28, DOOR.height + 0.28, 0.3],
      [
        DOOR.left + DOOR.width / 2 + side * (DOOR.width / 2 + 0.14),
        DOOR.height / 2 + 0.14,
        0.05,
      ],
      trim,
    );
  }
  addBox(
    [DOOR.width + 0.56, 0.28, 0.3],
    [DOOR.left + DOOR.width / 2, DOOR.height + 0.14, 0.05],
    trim,
  );
  // A window on the right
  addBox([3, 2, 0.16], [5.2, 2.3, 0.05], trim);
  addBox(
    [2.7, 1.7, 0.2],
    [5.2, 2.3, 0.05],
    new MeshStandardMaterial({ color: '#2b3540', roughness: 0.08 }),
  );
  addBox([0.08, 1.7, 0.24], [5.2, 2.3, 0.05], trim);
  addBox([2.7, 0.08, 0.24], [5.2, 2.3, 0.05], trim);
  // The concrete in front of the door
  addBox(
    [width + 2, 0.5, 10.5],
    [0, -0.22, 5],
    new MeshStandardMaterial({ color: '#a59d8f', roughness: 0.95 }),
  );
  garage.position.set(x, getHeight(x, z + 4) + 0.05, z);
  setShadows(garage);

  return garage;
}

function createGate(): Group {
  const { bottom, halfWidth, height } = GATE;
  const gate = new Group();
  const wood = new MeshStandardMaterial({ color: '#54463a', roughness: 0.85 });
  const { heading, x, z } = CIRCUIT.getPlace({ distance: 0, offset: 0 });
  const sign = drawSign('GARAGE', 2048, 220);

  for (const side of [-1, 1]) {
    const post = new Mesh(new BoxGeometry(0.36, 9, 0.36), wood);
    const face = new Mesh(
      new PlaneGeometry(2 * halfWidth, height),
      new MeshStandardMaterial({ map: sign, roughness: 0.6 }),
    );
    post.position.set(side * halfWidth, 2.4, 0);
    face.position.set(0, bottom + height / 2, side * 0.11);
    face.rotation.y = side > 0 ? 0 : Math.PI;
    gate.add(post, face);
  }
  const panel = new Mesh(
    new BoxGeometry(2 * halfWidth + 0.1, height + 0.1, 0.2),
    wood,
  );
  panel.position.y = bottom + height / 2;
  gate.add(panel);
  gate.position.set(x, getHeight(x, z), z);
  gate.rotation.y = heading;
  setShadows(gate);

  return gate;
}

/** Two rows of black and white squares across the road. */
function createLine(): Mesh {
  const columns = 22;
  const line = new Mesh(
    createRibbon({
      offsets: [
        [-ROAD_HALF_WIDTH, 0.045],
        [ROAD_HALF_WIDTH, 0.045],
      ],
      range: [-0.5, 0.5],
      stride: 1,
    }),
    new MeshStandardMaterial({
      map: drawTexture(columns * 16, 32, (context) => {
        for (let column = 0; column < columns; column++) {
          for (let row = 0; row < 2; row++) {
            context.fillStyle = (column + row) % 2 ? '#26241f' : '#e9e4d6';
            context.fillRect(column * 16, row * 16, 16, 16);
          }
        }
      }),
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      roughness: 0.8,
    }),
  );
  line.receiveShadow = true;

  return line;
}

/** Between two rows of squares. */
function drawSign(text: string, width: number, height: number) {
  return drawTexture(width, height, (context) => {
    const square = height / 11;

    context.fillStyle = RED;
    context.fillRect(0, 0, width, height);
    context.fillStyle = CREAM;

    for (let column = 0; column * square < width; column++) {
      const shift = (column % 2) * square;
      context.fillRect(column * square, shift, square, square);
      context.fillRect(
        column * square,
        height - 2 * square + shift,
        square,
        square,
      );
    }
    context.font = `italic 900 ${height * 0.62}px "Archivo Narrow", "Arial Narrow", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, width / 2, height * 0.53);
  });
}

function setShadows(group: Group): void {
  group.traverse((object) => {
    object.castShadow = true;
    object.receiveShadow = true;
  });
}
