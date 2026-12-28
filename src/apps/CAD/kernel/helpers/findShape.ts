import type { TopoDS_Shape } from 'replicad-opencascadejs';

import { type Shape3D } from 'replicad';

import { explore } from './explore';
import { getHashCode } from './getHashCode';

/** Much faster than the lists of replicad on the bodies that have thousands of edges. */
export function findShape(
  body: Shape3D,
  type: Parameters<typeof explore>[1],
  hashCode: number,
): TopoDS_Shape | undefined {
  return [...explore(body.wrapped, type)].find(
    (shape) => getHashCode(shape) === hashCode,
  );
}
