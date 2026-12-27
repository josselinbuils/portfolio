import { meshShape } from '@/apps/CADEditor/kernel/helpers/meshShape';
import { type EdgeRef } from '@/apps/CADEditor/types/Feature';

import {
  type FusionEdge,
  type FusionEdgeSet,
  type FusionFace,
  type FusionStepOf,
} from '../types/FusionTimeline';
import { findEdge, findFace } from './bodyParts';
import { type Conversion } from './Conversion';
import { tidy, toLength } from './geometry';

type RoundingStep = FusionStepOf<'ChamferFeature' | 'FilletFeature'>;

/** Enough for the kernel to end a fillet on another one that has the same size. */
const SMALLER = 0.9999;

/** Each set of edges has its own size. */
export async function convertRounding(
  conversion: Conversion,
  step: RoundingStep,
): Promise<void> {
  await conversion.tryEach(
    step,
    step.inputs.edgeSets.map(
      (edgeSet) => () => convertEdgeSet(conversion, step, edgeSet),
    ),
  );
}

async function addRounding(
  conversion: Conversion,
  { type }: RoundingStep,
  items: (FusionEdge | FusionFace)[],
  size: number,
): Promise<void> {
  await conversion.add({
    edges: items.flatMap((item) => findEdges(conversion, item)),
    size,
    type: type === 'FilletFeature' ? 'fillet' : 'chamfer',
  });
}

/** Tries with a size that hardly differs, then with an edge at a time, when the kernel cannot do it. */
async function convertEdgeSet(
  conversion: Conversion,
  step: RoundingStep,
  { distance, distanceTwo, edges = [], radius }: FusionEdgeSet,
): Promise<void> {
  const size = toLength(radius ?? distance);

  if (size === 0 || (distanceTwo && toLength(distanceTwo) !== size)) {
    throw new Error('only a single size is converted');
  }
  try {
    await addRounding(conversion, step, edges, size);
  } catch (error) {
    const smallerSize = tidy(size * SMALLER);

    try {
      await addRounding(conversion, step, edges, smallerSize);
      conversion.addNote(step, `made with a size of ${smallerSize} mm`);
    } catch {
      if (edges.length === 1) {
        throw error;
      }
      await conversion.tryEach(
        step,
        edges.map((edge) => () => addRounding(conversion, step, [edge], size)),
      );
    }
  }
}

/** A face stands for all the edges around it. */
function findEdges(
  conversion: Conversion,
  item: FusionEdge | FusionFace,
): EdgeRef[] {
  if (item.type === 'BRepEdge') {
    return [findEdge(conversion, item)];
  }
  const face = findFace(conversion, item);
  const { id, shape } = conversion.getBody(item.body.name);
  const { edges, faces } = meshShape(shape);

  if (!face) {
    throw new Error('the face to round was not found');
  }
  return faces[face.index].edges.map((index) => ({
    bodyId: id,
    center: edges[index].center,
    count: edges.length,
    index,
  }));
}
