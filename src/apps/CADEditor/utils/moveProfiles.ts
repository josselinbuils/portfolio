import {
  type Feature,
  type FeatureOf,
  type SketchContent,
} from '../types/Feature';
import { getSketchAreas } from './sketchProfile';
import { containsPoint, getArea } from './sketchSides';

/**
 * Finds the picked areas of a sketch again once it changed, as their numbers
 * depend on how its shapes cross each other.
 */
export function moveProfiles(
  profiles: number[],
  from: SketchContent,
  to: SketchContent,
): number[] {
  if (from.shapes === to.shapes) {
    return profiles;
  }
  const { areas } = getSketchAreas(from);
  const sizes = areas.map(({ shape }) => getArea(shape));
  const keys =
    from.shapes.length === to.shapes.length ? areas.map(({ key }) => key) : [];

  const moved = getSketchAreas(to).areas.flatMap(
    ({ innerPoint, key }, index) => {
      // An area that has other sides is where another one was
      const previous = keys.includes(key)
        ? keys.indexOf(key)
        : areas
            .flatMap(({ shape }, position) =>
              containsPoint(shape, innerPoint) ? [position] : [],
            )
            .toSorted((a, b) => sizes[a] - sizes[b])
            .at(0);

      return previous !== undefined && profiles.includes(previous)
        ? [index]
        : [];
    },
  );
  return new Set(moved).symmetricDifference(new Set(profiles)).size > 0
    ? moved
    : profiles;
}

/** Changes a sketch, and leaves the same areas picked in the features that use it. */
export function replaceSketch(
  features: Feature[],
  sketch: FeatureOf<'sketch'>,
): Feature[] {
  const previous = features.find(({ id }) => id === sketch.id);

  return features.map((feature) => {
    if (feature === previous) {
      return sketch;
    }
    if (
      previous?.type !== 'sketch' ||
      previous.shapes === sketch.shapes ||
      !('sketchId' in feature)
    ) {
      return feature;
    }
    const { otherProfiles } = feature;
    const move = <Item extends { profiles?: number[]; sketchId: string }>(
      item: Item,
    ): Item => {
      const profiles =
        item.profiles &&
        item.sketchId === sketch.id &&
        moveProfiles(item.profiles, previous, sketch);

      return profiles && profiles !== item.profiles
        ? { ...item, profiles }
        : item;
    };
    const moved = move(feature);
    const movedProfiles = otherProfiles?.map(move);

    return movedProfiles?.some((item) => !otherProfiles?.includes(item))
      ? { ...moved, otherProfiles: movedProfiles }
      : moved;
  });
}
