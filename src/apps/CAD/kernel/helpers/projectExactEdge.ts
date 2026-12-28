import { type Shape3D } from 'replicad';

import { type EdgeRef, type SketchShape } from '../../types/Feature';
import { type Plane } from '../../types/Model';
import { projectPoints } from '../../utils/projectEdge';
import { resolveEdge } from '../../utils/topologyRefs';
import { findShape } from './findShape';
import { getExactEdge } from './getExactEdge';
import { meshShape } from './meshShape';

/** Precise enough for the solids made from the edges of a body to match its faces. */
const PRECISION = 1e9;

/** What an edge of a body gives on a plane, if it still exists. */
export function projectExactEdge(
  body: Shape3D,
  ref: EdgeRef,
  plane: Plane,
  previous?: SketchShape,
): SketchShape | undefined {
  const { count, hashCode } = resolveEdge(ref, meshShape(body)) ?? {};
  const edge = hashCode && findShape(body, 'TopAbs_EDGE', hashCode);

  return edge
    ? projectPoints(getExactEdge(edge, count! / 2), plane, PRECISION, previous)
    : undefined;
}
