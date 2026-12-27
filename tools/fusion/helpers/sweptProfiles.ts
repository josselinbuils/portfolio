import {
  type FaceRef,
  type Point3,
  type SketchProfile,
} from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import { createPlane } from '@/apps/CADEditor/utils/plane';

import {
  type FusionBody,
  type FusionFace,
  type FusionProfile,
  type FusionProfiles,
} from '../types/FusionTimeline';
import { findFlatFace } from './bodyParts';
import { type Conversion } from './Conversion';
import { findProfiles } from './findProfiles';
import { getDistance3D, sampleCurve, toPoint } from './geometry';

/** Profiles that make a single solid, all of them being areas of sketches or a single face. */
export type ProfileGroup = {
  /** Undefined when the feature only makes or changes one body. */
  bodyName?: string;
  profiles: FusionProfile[] | [FusionFace];
};

export type SweptProfile = {
  center: Point3;
  /** Its own fields in the feature. */
  fields: SketchProfile & { face?: FaceRef };
  /** The one of Fusion: CADEditor may see the profile from the other side. */
  normal: Point3;
  /** Of the first profile. */
  plane: Plane;
};

/** Enough for the box around a circle. */
const CURVE_SEGMENTS = 16;

type SketchedProfile = Required<Pick<SketchProfile, 'profiles' | 'sketchId'>>;

/** Finds what a feature is made from in the converted sketches and bodies. */
export function convertProfiles(
  conversion: Conversion,
  { profiles }: ProfileGroup,
): SweptProfile {
  const [first] = profiles;

  if (first.type === 'BRepFace') {
    const face = findFlatFace(conversion, first);

    if (!face) {
      throw new Error('the face it is made from was not found');
    }
    return {
      center: toPoint(first.centroid),
      fields: { face, sketchId: '' },
      normal: face.normal,
      plane: createPlane(face),
    };
  }
  const areas = profiles as FusionProfile[];
  const [main, ...otherProfiles] = [
    ...Map.groupBy(areas, ({ sketch }) => sketch.index),
  ].map(([index, group]): SketchedProfile => {
    const sketch = getSketch(conversion, index);

    return {
      profiles: findProfiles(conversion, sketch, group),
      sketchId: sketch.id,
    };
  });
  const { normal, support, toWorld } = getSketch(
    conversion,
    first.sketch.index,
  );

  return {
    center: toWorld(first.centroid),
    fields: { ...main, ...(otherProfiles.length > 0 && { otherProfiles }) },
    normal,
    plane: support,
  };
}

export function getSketch({ sketches }: Conversion, index: number) {
  const sketch = sketches.get(index);

  if (!sketch) {
    throw new Error('its sketch was left out');
  }
  return sketch;
}

/** A feature of CADEditor only makes one body, from areas of sketches or from one face. */
export function groupProfiles(
  conversion: Conversion,
  profile: FusionProfiles,
  bodies: FusionBody[],
): ProfileGroup[] {
  const profiles = [profile ?? []].flat();
  const areas = profiles.filter(
    ({ type }) => type === 'Profile',
  ) as FusionProfile[];
  const faces = profiles.filter(
    ({ type }) => type === 'BRepFace',
  ) as FusionFace[];

  if (profiles.length === 0) {
    throw new Error('its profile is lost in Fusion');
  }
  const groups: ProfileGroup[] = [
    ...(bodies.length > 1
      ? [
          ...Map.groupBy(areas, (area) =>
            findOwner(getPoints(conversion, area), bodies),
          ),
        ].map(([bodyName, group]) => ({ bodyName, profiles: group }))
      : [{ profiles: areas }]),
    ...faces.map((face): ProfileGroup => ({
      bodyName:
        bodies.length > 1
          ? findOwner([toPoint(face.centroid)], bodies)
          : undefined,
      profiles: [face],
    })),
  ];

  return groups.filter((group) => group.profiles.length > 0);
}

/** Smallest body whose box contains some points, or almost: the feature may start further. */
function findOwner(points: Point3[], bodies: FusionBody[]): string {
  const [{ name }] = bodies
    .map(({ boundingBox, name: bodyName }) => {
      const [min, max] = [boundingBox.min, boundingBox.max].map(toPoint);
      const gaps = points.flatMap((point) =>
        point.map((value, axis) =>
          Math.max(min[axis] - value, value - max[axis], 0),
        ),
      );
      return {
        gap: Math.round(gaps.reduce((sum, gap) => sum + gap, 0) * 100),
        name: bodyName,
        size: getDistance3D(min, max),
      };
    })
    .sort((a, b) => a.gap - b.gap || a.size - b.size);

  return name;
}

function getPoints(
  conversion: Conversion,
  { loops, sketch }: FusionProfile,
): Point3[] {
  const { toWorld } = getSketch(conversion, sketch.index);

  return loops.flatMap(({ curves }) =>
    curves.flatMap(({ geometry }) =>
      sampleCurve(geometry, CURVE_SEGMENTS).map(toWorld),
    ),
  );
}
