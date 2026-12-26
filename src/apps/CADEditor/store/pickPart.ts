import { type FeatureOf } from '../types/Feature';
import { type MeasuredItem } from '../types/Measure';
import { type Body } from '../types/Model';
import { getMissingPart } from '../utils/extrusion';
import { toggleTarget } from '../utils/features';
import { isOwnAxis } from '../utils/sketchEntities';
import {
  createAxisRef,
  createEndRef,
  createFaceRef,
} from '../utils/topologyRefs';

/**
 * Gives what is clicked on a body to an extrusion or to a revolution: what it is
 * waiting for, otherwise its profile, or one more body to change. Returns
 * undefined when it cannot be used.
 */
export function pickPart(
  feature: FeatureOf<'extrude' | 'revolve'>,
  item: MeasuredItem,
  bodies: Body[],
  isAdding: boolean,
): FeatureOf<'extrude' | 'revolve'> | undefined {
  const missingPart = getMissingPart(feature);

  if (
    feature.type === 'extrude' &&
    (missingPart === 'end' || missingPart === 'otherEnd')
  ) {
    const { end, otherSide } = feature;
    const ref = createEndRef(item, bodies);

    if (!ref) {
      return;
    }
    return missingPart === 'end'
      ? { ...feature, end: { ...end!, ref } }
      : {
          ...feature,
          otherSide: { ...otherSide!, end: { ...otherSide!.end!, ref } },
        };
  }
  if (item.kind === 'point') {
    return;
  }
  if (feature.type === 'revolve' && missingPart === 'axis') {
    const axis = createAxisRef(item, bodies);

    return axis && { ...feature, axis };
  }
  if (isAdding && !missingPart) {
    return feature.operation === 'new'
      ? undefined
      : toggleTarget(feature, item.bodyId);
  }
  const face = createFaceRef(item, bodies);

  if (!face) {
    return;
  }
  if (feature.type === 'extrude' && missingPart === 'start') {
    return { ...feature, start: { ...feature.start!, face } };
  }
  const isNew = feature.sketchId !== '' || !feature.face;
  const change = {
    face,
    ...(isNew && { operation: 'join' as const }),
    profiles: undefined,
    sketchId: '',
    targetId: face.bodyId,
  };

  if (feature.type === 'extrude') {
    const { distance } = feature;

    return {
      ...feature,
      ...change,
      distance: isNew ? Math.abs(distance) : distance,
    };
  }
  const { axis } = feature;

  return {
    ...feature,
    ...change,
    axis: axis && isOwnAxis(axis) ? undefined : axis,
  };
}
