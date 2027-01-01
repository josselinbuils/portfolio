import {
  BoxGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
} from 'three';

import { BARRIER_OFFSET, CIRCUIT } from '../engine/circuit';
import { createRibbon } from './createRibbon';
import { drawTexture } from './drawTexture';
import { findTurns } from './findTurns';
import { getHeight } from './getHeight';

/** How tight a turn has to be to be announced, in metres. */
const BOARD_RADIUS = 42;
/** Between two boards, in metres. */
const BOARD_GAP = 8;
const POST_HEIGHT = 0.85;

/** Around the track, with arrows behind them in the tight turns. */
export function createBarriers(): Group {
  const barriers = new Group();
  const steel = new MeshStandardMaterial({
    color: '#a9a8a2',
    metalness: 0.55,
    roughness: 0.5,
    side: DoubleSide,
  });

  for (const side of [-1, 1]) {
    const rail = new Mesh(
      createRibbon({
        offsets: [
          [0.06, 0.4],
          [0, 0.47],
          [0.07, 0.56],
          [0, 0.66],
          [0.06, 0.73],
        ].map(([depth, height]) => [side * (BARRIER_OFFSET + depth), height]),
      }),
      steel,
    );
    rail.castShadow = true;
    rail.receiveShadow = true;
    barriers.add(rail);
  }
  barriers.add(createPosts(steel), ...createBoards());

  return barriers;
}

function createBoards(): Group[] {
  const width = 512;
  const height = 256;
  const arrows = drawTexture(width, height, (context) => {
    context.fillStyle = '#f3e9d2';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#a3161c';

    for (let left = 30; left < width - 60; left += 160) {
      context.beginPath();
      context.moveTo(left, 24);
      context.lineTo(left + 56, 24);
      context.lineTo(left + 130, height / 2);
      context.lineTo(left + 56, height - 24);
      context.lineTo(left, height - 24);
      context.lineTo(left + 74, height / 2);
      context.fill();
    }
  });
  const faces = [1, -1].map((side) => {
    const geometry = new PlaneGeometry(2.2, 1.1);
    const { uv } = geometry.attributes;

    for (let index = 0; index < uv.count; index++) {
      uv.setX(index, side > 0 ? uv.getX(index) : 1 - uv.getX(index));
    }
    return geometry;
  });
  const back = new BoxGeometry(2.24, 1.14, 0.05);
  const post = new BoxGeometry(0.08, 2, 0.06);
  const faceMaterial = new MeshStandardMaterial({
    map: arrows,
    roughness: 0.6,
  });
  const wood = new MeshStandardMaterial({ color: '#4b4137', roughness: 0.9 });

  return findTurns(BOARD_RADIUS).flatMap(({ end, isToTheRight, start }) =>
    [-1, 0, 1].map((index) => {
      const board = new Group();
      const distance = (start + end) / 2 + index * BOARD_GAP;
      const { x, z } = CIRCUIT.getPlace({
        distance,
        offset: (isToTheRight ? -1 : 1) * (BARRIER_OFFSET + 0.9),
      });
      const target = CIRCUIT.getPlace({ distance: start - 20, offset: 0 });
      const face = new Mesh(faces[isToTheRight ? 0 : 1], faceMaterial);
      const panel = new Mesh(back, wood);
      const posts = [-0.8, 0.8].map((left) => {
        const mesh = new Mesh(post, wood);
        mesh.position.set(left, 0.9, -0.05);
        return mesh;
      });

      face.position.set(0, 1.5, 0.03);
      panel.position.set(0, 1.5, 0);
      board.add(face, panel, ...posts);
      board.position.set(x, getHeight(x, z), z);
      board.rotation.y = Math.atan2(target.x - x, target.z - z);
      board.traverse((object) => {
        object.castShadow = true;
      });

      return board;
    }),
  );
}

function createPosts(material: MeshStandardMaterial): InstancedMesh {
  const { stepLength, steps } = CIRCUIT;
  const posts = new InstancedMesh(
    new BoxGeometry(0.12, POST_HEIGHT, 0.1),
    material,
    2 * steps.length,
  );
  const post = new Object3D();

  for (let index = 0; index < 2 * steps.length; index++) {
    const side = index % 2 ? 1 : -1;
    const { heading, x, z } = CIRCUIT.getPlace({
      distance: Math.floor(index / 2) * stepLength,
      offset: side * (BARRIER_OFFSET + 0.14),
    });
    post.position.set(x, getHeight(x, z) + POST_HEIGHT / 2 - 0.1, z);
    post.rotation.y = heading;
    post.updateMatrix();
    posts.setMatrixAt(index, post.matrix);
  }
  posts.castShadow = true;

  return posts;
}
