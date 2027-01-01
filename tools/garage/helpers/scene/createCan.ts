import { type Mesh } from 'three';

import { type Point3 } from '@/apps/CAD/types/Feature';

import { createCylinder, createTurned, getSteel } from './parts';
import { createLabel } from './textures';

export function createCan(
  [x, y, z]: Point3,
  radius: number,
  height: number,
  color: string,
  text?: string,
): Mesh[] {
  const tin = getSteel('#c9cdd1');

  return [
    createCylinder([x, y + height / 2, z], radius, height, {
      color: text ? 'white' : color,
      map: text ? createLabel(color, text) : null,
      roughness: 0.35,
    }),
    createTurned(
      [x, y + height, z],
      [
        [radius * 1.04, -0.05],
        [radius * 1.04, 0.07],
        [radius * 0.9, 0.1],
        [radius * 0.86, -0.02],
        [0, -0.02],
      ],
      tin,
    ),
    createTurned(
      [x, y, z],
      [
        [radius, 0],
        [radius * 1.04, 0.03],
        [radius * 1.04, 0.12],
        [radius, 0.14],
      ],
      tin,
    ),
  ];
}
