import { type Vector3 } from 'three';

import { type VehicleNode } from '../createGlb';
import { type Part, simplify } from '../createParts';
import { type Cloth } from './Cloth';
import { createLoft } from './fields';
import { paint, polygonise, raise } from './polygonise';
import { RIDERS } from './riders';

/** Of the cells of the grids, in metres. */
const BODY_CELL = 0.0055;
const HEAD_CELL = 0.0035;
const ERROR = 0.0012;

/** The rider of a motorbike: a body, and a head that turns around its neck. */
export function createRider(
  id: string,
): { body: Part[]; head: VehicleNode } | undefined {
  const rider = RIDERS[id]?.();

  if (!rider) {
    return undefined;
  }
  const { clothes, helmet, skeleton } = rider;
  const { head, neck } = skeleton;
  const scarf: Cloth = {
    box: clothes[0].box,
    color: '#1b1a1c',
    field: createLoft([
      { at: [0, neck.y - 0.05, neck.z - 0.02], front: 0.062, side: 0.064 },
      { at: [0, neck.y + 0.03, neck.z + 0.01], front: 0.063, side: 0.064 },
      { at: [0, neck.y + 0.11, neck.z + 0.05], front: 0.066, side: 0.066 },
    ]),
    material: 'matte',
  };

  return {
    body: [...clothes, scarf].map((cloth) => createPart(cloth, BODY_CELL)),
    head: {
      name: 'head',
      parts: helmet.map((cloth) => createPart(cloth, HEAD_CELL, head)),
      position: neck,
    },
  };
}

function createPart(
  { box, color, field, material, patches = [], wear }: Cloth,
  cell: number,
  position?: Vector3,
): Part {
  const surface = polygonise(raise(field, patches), box, cell);
  const geometry = simplify(paint(surface, color, patches, wear), ERROR, 1.2);

  if (position) {
    geometry.translate(position.x, position.y, position.z);
  }
  return { geometry, material };
}
