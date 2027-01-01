import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  Path,
  Shape,
  Vector2,
} from 'three';

import { type Point2, type Point3 } from '@/apps/CAD/types/Feature';

import { PLANKS } from './textures';

/** Only a color, or more. The picture of a material can be repeated along the sides of a part. */
export type Look =
  string | (MeshPhysicalMaterialParameters & { repeat?: Point2 });

export const PAINTS = {
  black: '#26282b',
  blue: '#153b66',
  red: '#6a0b10',
  yellow: '#c4922a',
};
export const WOOD: Look = { map: PLANKS, repeat: [0.5, 1], roughness: 0.7 };

/** Turns what stands up towards us. */
export const FACING: Point3 = [Math.PI / 2, 0, 0];
/** Lays down what stands up. */
export const LYING: Point3 = [0, 0, Math.PI / 2];

export function createArc(
  [x, y]: Point2,
  radius: number,
  start: number,
  end: number,
): Point2[] {
  const count = 14;

  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = start + ((end - start) * index) / count;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}

export function createBox(
  at: Point3,
  size: Point3,
  look: Look,
  turn?: Point3,
): Mesh {
  return createPart(new BoxGeometry(...size), at, look, turn);
}

export function createCylinder(
  at: Point3,
  radius: number,
  height: number,
  look: Look,
  turn?: Point3,
): Mesh {
  return createPart(
    new CylinderGeometry(radius, radius, height, 40),
    at,
    look,
    turn,
  );
}

export function createDisc(at: Point3, radius: number, look: Look): Mesh {
  return createPart(new CircleGeometry(radius, 48), at, look);
}

export function createPart(
  geometry: BufferGeometry,
  at: Point3,
  look: Look,
  turn: Point3 = [0, 0, 0],
): Mesh {
  const { repeat = [1, 1], ...material } =
    typeof look === 'string' ? { color: look } : look;
  const { uv } = geometry.attributes;

  for (let index = 0; index < uv.count; index++) {
    uv.setXY(index, uv.getX(index) * repeat[0], uv.getY(index) * repeat[1]);
  }
  const part = new Mesh(
    geometry,
    new MeshPhysicalMaterial({ roughness: 0.8, side: DoubleSide, ...material }),
  );
  part.position.set(...at);
  part.rotation.set(...turn);

  return part;
}

/** Cut in a sheet. */
export function createPlate(
  at: Point3,
  outline: Point2[],
  depth: number,
  look: Look,
  {
    bevel = 0.04,
    hole = [] as Point2[],
    turn = undefined as Point3 | undefined,
  } = {},
): Mesh {
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));

  if (hole.length > 0) {
    shape.holes.push(new Path(hole.map(([x, y]) => new Vector2(x, y))));
  }
  return createPart(
    new ExtrudeGeometry(shape, {
      bevelSegments: 2,
      bevelSize: bevel,
      bevelThickness: bevel,
      depth,
    }),
    at,
    look,
    turn,
  );
}

/** Made on a lathe, from the radius and the height of each point of its profile. */
export function createTurned(at: Point3, profile: Point2[], look: Look): Mesh {
  return createPart(
    new LatheGeometry(
      profile.map(([radius, height]) => new Vector2(radius, height)),
      48,
    ),
    at,
    look,
  );
}

export function getSteel(color: string): Look {
  return { color, metalness: 1, roughness: 0.32 };
}
