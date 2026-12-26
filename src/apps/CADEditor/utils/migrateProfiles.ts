import { type Feature } from '../types/Feature';
import { getSketchAreas } from './sketchProfile';
import { createFillTest } from './uncutShapes';

/**
 * The first version of the documents numbered the closed shapes as they were
 * drawn, whether they crossed each other or not. Gives the areas that they fill.
 */
export function migrateProfiles(features: Feature[]): Feature[] {
  return features.map((feature) => {
    if (!('sketchId' in feature) || !feature.profiles) {
      return feature;
    }
    const sketch = features.find(({ id }) => id === feature.sketchId);

    if (sketch?.type !== 'sketch') {
      return feature;
    }
    const { areas, uncutShapes } = getSketchAreas(sketch);
    const isFilled = createFillTest(uncutShapes, feature.profiles);

    return {
      ...feature,
      profiles: areas.flatMap(({ innerPoint }, index) =>
        isFilled(innerPoint) ? [index] : [],
      ),
    };
  });
}
