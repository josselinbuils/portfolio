import { type Feature, type FeatureOf } from '../types/Feature';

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

/** From a face, going into the body cuts it and going out of it adds to it. */
export function setDistance(
  extrusion: FeatureOf<'extrude'>,
  distance: number,
  features: Feature[],
): FeatureOf<'extrude'> {
  const isReversed =
    distance !== 0 && Math.sign(distance) !== Math.sign(extrusion.distance);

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
