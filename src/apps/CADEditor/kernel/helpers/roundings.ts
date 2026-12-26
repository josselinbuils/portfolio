import {
  type Edge,
  makeVertex,
  measureDistanceBetween,
  measureShapeLinearProperties,
  type Shape3D,
} from 'replicad';

import { type EdgeRef, type FeatureOf } from '../../types/Feature';
import { subtract } from '../../utils/plane';
import { resolveEdge } from '../../utils/topologyRefs';
import { type Tool } from './applyFeature';
import { FeatureError } from './FeatureError';
import { meshShape } from './meshShape';

/** Where an edge is compared with a solid, from its start to its end. */
const POSITIONS = [0.3, 0.6];
const TOLERANCE = 1e-4;

/** Edges that were rounded, as they were before. */
export type Rounding = Pick<
  FeatureOf<'chamfer' | 'fillet'>,
  'size' | 'type'
> & { bodyId: string; edges: Edge[] };

/** What a feature adds or removes is repeated with its rounded edges. */
export function addRoundings(tool: Tool, roundings: Rounding[]): Tool {
  const { operation, otherTargetIds = [], solids, targetId } = tool;

  return {
    ...tool,
    roundings: [
      ...tool.roundings,
      ...roundings
        .filter(
          ({ bodyId }) =>
            operation !== 'new' &&
            [targetId, ...otherTargetIds].includes(bodyId),
        )
        .map((rounding) => ({
          ...rounding,
          edges: rounding.edges.filter((edge) =>
            solids.some((solid) => isOnSolid(edge, solid)),
          ),
        }))
        .filter(({ edges }) => edges.length > 0),
    ],
  };
}

/** Finds the edges of a body that are at the same place as others. */
export function findEdges(body: Shape3D, others: Edge[]): Edge[] {
  const edges = body.edges.map((edge) => ({ ...getProperties(edge), edge }));

  return others
    .map(getProperties)
    .flatMap(({ center, length }) =>
      edges
        .filter(
          (candidate) =>
            Math.abs(candidate.length - length) < TOLERANCE &&
            Math.hypot(...subtract(candidate.center, center)) < TOLERANCE,
        )
        .map(({ edge }) => edge),
    );
}

export function getEdges(body: Shape3D, refs: EdgeRef[]): Edge[] {
  const mesh = meshShape(body);
  const hashCodes = new Set(
    refs.map((ref) => {
      const edge = resolveEdge(ref, mesh);

      if (!edge) {
        throw new FeatureError(
          'An edge it uses no longer exists. Edit it to pick the edges again.',
        );
      }
      return edge.hashCode;
    }),
  );
  return body.edges.filter(({ hashCode }) => hashCodes.has(hashCode));
}

function getProperties(edge: Edge) {
  const properties = measureShapeLinearProperties(edge);
  const { centerOfMass: center, length } = properties;
  properties.delete();

  return { center, length };
}

function isOnSolid(edge: Edge, { faces }: Shape3D): boolean {
  return POSITIONS.every((position) => {
    const vertex = makeVertex(edge.pointAt(position));

    return faces.some(
      (face) => measureDistanceBetween(vertex, face) < TOLERANCE,
    );
  });
}
