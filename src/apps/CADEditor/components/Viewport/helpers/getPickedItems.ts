import {
  type CornerRef,
  type Feature,
  type SeatRef,
} from '../../../types/Feature';
import { type MeasuredItem } from '../../../types/Measure';
import { type Body } from '../../../types/Model';
import { resolveCorner, resolveSeat } from '../../../utils/topologyRefs';

/** What an extrusion or a revolution uses on the bodies. */
export function getPickedItems(
  feature: Feature | undefined,
  bodies: Body[],
): MeasuredItem[] {
  if (feature?.type !== 'extrude' && feature?.type !== 'revolve') {
    return [];
  }
  const refs: (CornerRef | SeatRef | undefined)[] = [];

  if (feature.sketchId === '' && feature.face) {
    refs.push({ ...feature.face, kind: 'face' });
  }
  if (feature.type === 'extrude') {
    const { end, otherSide, start } = feature;

    if (start?.from === 'face' && start.face) {
      refs.push({ ...start.face, kind: 'face' });
    }
    refs.push(end?.ref, otherSide?.end?.ref);
  } else if (typeof feature.axis === 'object' && 'bodyId' in feature.axis) {
    refs.push(feature.axis);
  }

  return refs.flatMap((ref): MeasuredItem[] => {
    const body = bodies.find(({ id }) => id === ref?.bodyId);

    if (!body || !ref) {
      return [];
    }
    if (ref.kind === 'corner') {
      const point = resolveCorner(ref, body);
      return point ? [{ kind: 'point', point }] : [];
    }
    const { bodyId, kind } = ref;
    const index = resolveSeat(ref, body);

    return index >= 0 ? [{ bodyId, index, kind }] : [];
  });
}
