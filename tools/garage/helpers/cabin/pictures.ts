import {
  BufferAttribute,
  type BufferGeometry,
  CircleGeometry,
  type Matrix4,
  ShapeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { type VehicleNode } from '../createGlb';
import { type Part } from '../createParts';
import { type MaterialName } from '../materials';
import { createOutline, createRectangle } from './shapes';

/** Draws in millimetres, from the middle, with the top at the negative ones. */
export type Draw = (context: CanvasRenderingContext2D) => void;

/** In millimetres, from the middle of what it is on. */
type ScreenPlace = {
  height: number;
  radius?: number[];
  width: number;
  x?: number;
  y?: number;
};

/** A round picture that faces the driver. */
export function createDisc(
  radius: number,
  pixels: number,
  draw: Draw,
): { picture: HTMLCanvasElement; shape: BufferGeometry } {
  return {
    picture: drawPicture(pixels, pixels, pixels / 2 / radius, draw),
    shape: new CircleGeometry(radius, 64),
  };
}

/** A screen that the race draws by itself. */
export function createPictureNode(
  name: string,
  picture: HTMLCanvasElement,
  place: Matrix4,
  size: ScreenPlace,
): VehicleNode {
  return {
    name,
    parts: [
      createPicturePart('screen', picture, createScreenShape(place, size)),
    ],
    position: new Vector3(),
  };
}

/** Shapes in millimetres, with the places of their picture. */
export function createPicturePart(
  material: MaterialName,
  picture: HTMLCanvasElement,
  ...shapes: BufferGeometry[]
): Part {
  const geometry = mergeGeometries(shapes).scale(0.001, 0.001, 0.001);
  const { count } = geometry.attributes.position;
  geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array(4 * count).fill(1), 4),
  );
  return { geometry, material, picture };
}

/** In front of a glass, so that it shows. */
export function createScreenShape(
  place: Matrix4,
  { height, radius, width, x = 0, y = 0 }: ScreenPlace,
): BufferGeometry {
  const shape = new ShapeGeometry(
    createOutline(createRectangle(width, height), radius),
  );
  const { uv } = shape.attributes;

  for (let index = 0; index < uv.count; index++) {
    uv.setXY(
      index,
      uv.getX(index) / width + 0.5,
      uv.getY(index) / height + 0.5,
    );
  }
  return shape.translate(x, y, 0.4).applyMatrix4(place);
}

/** A picture on its own, of a size in pixels. */
export function drawPicture(
  width: number,
  height: number,
  scale: number,
  draw: Draw,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.height = height;
  canvas.width = width;

  const context = canvas.getContext('2d')!;
  context.translate(width / 2, height / 2);
  context.scale(scale, scale);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  draw(context);

  return canvas;
}
