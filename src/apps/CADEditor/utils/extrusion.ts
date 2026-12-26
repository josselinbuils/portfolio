import {
  type ExtrusionExtent,
  type Feature,
  type FeatureOf,
} from '../types/Feature';
import { type Plane } from '../types/Model';
import { getDistanceAlong } from './plane';

/** How far an extrusion goes, on one side or on both of them. */
export type Extent = SideExtent | 'symmetric' | 'twoSides';

/** What an extrusion or a revolution still needs to be computed. */
export type MissingPart = 'axis' | 'end' | 'otherEnd' | 'profile' | 'start';

export type SideExtent = 'distance' | 'end' | 'throughAll';

/** 1 when it goes the way the profile faces, otherwise -1. The axis starts from the profile. */
export function getDirection(
  { distance, end }: ExtrusionExtent,
  { normal, origin }: Plane,
): number {
  const { ref } = end ?? {};

  if (!ref) {
    return Math.sign(distance) || 1;
  }
  const height = getDistanceAlong(
    normal,
    origin,
    ref.kind === 'corner'
      ? { normal, origin: ref.point }
      : { normal: ref.normal ?? normal, origin: ref.center },
  );
  return Math.sign(height) || 1;
}

export function getExtent(extrusion: FeatureOf<'extrude'>): Extent {
  if (extrusion.otherSide) {
    return 'twoSides';
  }
  return extrusion.isSymmetric && !extrusion.throughAll
    ? 'symmetric'
    : getSideExtent(extrusion);
}

/** What the user has to pick next. */
export function getMissingPart(feature: Feature): MissingPart | undefined {
  if (feature.type !== 'extrude' && feature.type !== 'revolve') {
    return;
  }
  if (feature.sketchId === '' && !feature.face) {
    return 'profile';
  }
  if (feature.type === 'revolve') {
    return feature.axis ? undefined : 'axis';
  }
  const { end, otherSide, start } = feature;

  if (start?.from === 'face' && !start.face) {
    return 'start';
  }
  if (end && !end.ref) {
    return 'end';
  }
  return otherSide?.end && !otherSide.end.ref ? 'otherEnd' : undefined;
}

export function getSideExtent({
  end,
  throughAll,
}: ExtrusionExtent): SideExtent {
  if (end) {
    return 'end';
  }
  return throughAll ? 'throughAll' : 'distance';
}

export function isOnFace(
  { sketchId }: { sketchId: string },
  features: Feature[],
): boolean {
  const sketch = features.find(({ id }) => id === sketchId);

  return (
    sketchId === '' ||
    (sketch?.type === 'sketch' && typeof sketch.plane !== 'string')
  );
}

/** From a face, going into the body cuts it and going out of it adds to it, unless it does both. */
export function setDistance(
  extrusion: FeatureOf<'extrude'>,
  distance: number,
  features: Feature[],
): FeatureOf<'extrude'> {
  const isReversed =
    !extrusion.isSymmetric &&
    !extrusion.otherSide &&
    distance !== 0 &&
    Math.sign(distance) !== Math.sign(extrusion.distance);

  return {
    ...extrusion,
    distance,
    operation:
      isReversed &&
      ['cut', 'join'].includes(extrusion.operation) &&
      isOnFace(extrusion, features)
        ? distance < 0
          ? 'cut'
          : 'join'
        : extrusion.operation,
  };
}

export function setExtent(
  extrusion: FeatureOf<'extrude'>,
  extent: Extent,
  features: Feature[],
): FeatureOf<'extrude'> {
  const { distance, operation } = extrusion;

  if (extent === 'twoSides') {
    return {
      ...extrusion,
      isSymmetric: undefined,
      otherSide: { distance: Math.abs(distance), throughAll: false },
    };
  }
  const change = { isSymmetric: undefined, otherSide: undefined };

  if (extent === 'symmetric') {
    return {
      ...setSideExtent(extrusion, 'distance'),
      ...change,
      distance: Math.abs(distance),
      isSymmetric: true,
    };
  }
  return {
    ...setSideExtent(extrusion, extent),
    ...change,
    // Going out of the face would not cut anything
    distance:
      operation === 'cut' && isOnFace(extrusion, features)
        ? -Math.abs(distance)
        : distance,
  };
}

export function setSideExtent<Type extends ExtrusionExtent>(
  side: Type,
  extent: SideExtent,
): Type {
  return {
    ...side,
    end: extent === 'end' ? (side.end ?? { offset: 0 }) : undefined,
    throughAll: extent === 'throughAll',
  };
}
