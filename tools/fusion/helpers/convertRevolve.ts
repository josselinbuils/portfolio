import {
  type FeatureOf,
  type Point2,
  type RevolveAxis,
} from '@/apps/CADEditor/types/Feature';
import {
  add,
  cross,
  dot,
  planeToWorld,
  subtract,
  worldToPlane,
} from '@/apps/CADEditor/utils/plane';
import {
  getAxisPoints,
  isOwnAxis,
} from '@/apps/CADEditor/utils/sketchEntities';

import { type FusionStepOf } from '../types/FusionTimeline';
import { addSolids } from './addSolids';
import { findEdge, findFace } from './bodyParts';
import { type Conversion } from './Conversion';
import { tidyPoint, toDegrees, toPoint } from './geometry';
import { getSketch, type SweptProfile } from './sweptProfiles';

type RevolveStep = FusionStepOf<'RevolveFeature'>;

const AXIS_LENGTH = 10;
const FULL_TURN = 360;

export async function convertRevolve(
  conversion: Conversion,
  step: RevolveStep,
): Promise<void> {
  const { axis: fusionAxis, extentDefinition } = step.inputs;
  const { isSymmetric } = extentDefinition;
  const angle = toDegrees(extentDefinition.angle.value);

  if (extentDefinition.type !== 'AngleExtentDefinition') {
    throw new Error(`${extentDefinition.type} is not converted`);
  }
  await addSolids(conversion, step, async (swept) => {
    const axis = await convertAxis(conversion, fusionAxis, swept);
    const isFlipped = angle * getTurnSide(conversion, axis, swept) < 0;
    const isWhole = Math.abs(angle) === FULL_TURN;

    return {
      angle: Math.abs(angle),
      axis,
      ...(isFlipped && !isSymmetric && !isWhole && { isFlipped }),
      ...(isSymmetric && { isSymmetric }),
      type: 'revolve',
    };
  });
}

/** The axis can be drawn in a sketch, on a body or be one of the design. */
async function convertAxis(
  conversion: Conversion,
  axis: RevolveStep['inputs']['axis'],
  { fields, plane }: SweptProfile,
): Promise<RevolveAxis> {
  switch (axis.type) {
    case 'BRepEdge':
      return { ...findEdge(conversion, axis), kind: 'edge' };
    case 'BRepFace': {
      const face = findFace(conversion, axis);

      if (!face) {
        throw new Error('the face it turns around was not found');
      }
      return face;
    }
    case 'ConstructionAxis': {
      const { direction, origin } = axis.geometry;
      const [start, end] = [
        toPoint(origin),
        add(toPoint(origin), direction, AXIS_LENGTH),
      ].map((point) => tidyPoint(worldToPlane(plane, point)));
      const ownAxis = getPlaneAxis(start, end);

      return ownAxis && fields.sketchId !== ''
        ? ownAxis
        : {
            index: 0,
            kind: 'edge',
            shape: 0,
            sketchId: await drawAxis(conversion, fields, [start, end]),
          };
    }
    case 'SketchLine': {
      const { id, indexes } = getSketch(conversion, axis.sketch.index);
      const shape = indexes.get(axis.id);

      if (shape === undefined) {
        throw new Error('the line it turns around was left out');
      }
      return {
        index: 0,
        kind: 'edge',
        shape,
        ...(id !== fields.sketchId && { sketchId: id }),
      };
    }
  }
}

/** Alone in a sketch on the plane of the profile. */
function drawAxis(
  conversion: Conversion,
  { face, sketchId }: SweptProfile['fields'],
  points: Point2[],
): Promise<string> {
  const sketch = conversion.features.find(({ id }) => id === sketchId) as
    FeatureOf<'sketch'> | undefined;

  return conversion.add({
    offset: sketch?.offset ?? 0,
    plane: sketch?.plane ?? face!,
    shapes: [{ construction: true, points, type: 'line' }],
    type: 'sketch',
  });
}

/** One of the axes of the sketch, when they are the same line. */
function getPlaneAxis(
  ...points: Point2[]
): 'horizontal' | 'vertical' | undefined {
  if (points.every(([, y]) => y === 0)) {
    return 'horizontal';
  }
  return points.every(([x]) => x === 0) ? 'vertical' : undefined;
}

/** Positive when the profile first moves the way it faces in Fusion, which is what a positive angle does there. */
function getTurnSide(
  { state }: Conversion,
  axis: RevolveAxis,
  { center, fields, normal, plane }: SweptProfile,
): number {
  const { shapes = [] } = state.sketches.get(fields.sketchId) ?? {};
  const points = isOwnAxis(axis) && getAxisPoints(shapes, axis);

  // It moves the way it faces in CADEditor too around any other axis
  if (!points) {
    return dot(plane.normal, normal);
  }
  const [start, end] = points.map((point) => planeToWorld(plane, point));

  return dot(cross(subtract(end, start), subtract(center, start)), normal);
}
