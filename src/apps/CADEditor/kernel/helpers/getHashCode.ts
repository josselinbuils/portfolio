import type { TopoDS_Shape } from 'replicad-opencascadejs';

import { getOC, HASH_CODE_MAX } from 'replicad';

/** Same identifier as the one of the edges meshed by replicad. */
export function getHashCode(shape: TopoDS_Shape): number {
  return getOC().ReplicadShapeHasher.HashCode(shape, HASH_CODE_MAX);
}
