import {
  type BodyLook,
  type Feature,
  type MaterialId,
} from '@/apps/CADEditor/types/Feature';
import { isVisible, withMaterial } from '@/apps/CADEditor/utils/features';
import { type SavedDocument } from '@/apps/CADEditor/utils/savedDocument';

import {
  type FusionAppearance,
  type FusionLookedBody,
  type FusionTimeline,
} from '../types/FusionTimeline';
import { type Conversion } from './Conversion';

/** Words of the names of Fusion, the first ones win. */
const MATERIAL_WORDS: [RegExp, MaterialId][] = [
  [/rubber|silicone|tpu/i, 'rubber'],
  [/glass|acrylic|transparent/i, 'glass'],
  [/alumini?um/i, 'aluminium'],
  [/brass|bronze|gold/i, 'brass'],
  [/copper/i, 'copper'],
  [/steel|iron|chrome|nickel|titanium/i, 'steel'],
  [/matte/i, 'matte'],
];

/** Bodies with the names and the looks of Fusion, and without what it hides. */
export function createDocument(
  { bodyIds, features, sketches, state }: Conversion,
  { appearances = [], components, timeline }: FusionTimeline,
): SavedDocument {
  const bodies = new Map(
    components.flatMap((component) =>
      component.bodies.flatMap((body): [string, FusionLookedBody][] => {
        const id = bodyIds.get(body.name);
        return id === undefined ? [] : [[id, body]];
      }),
    ),
  );
  const shownSketchIds = [...sketches].flatMap(([index, { id }]) => {
    const step = timeline[index];
    return step.type === 'Sketch' && step.sketch.isVisible ? [id] : [];
  });

  return {
    features: features.map((feature) =>
      labelBodies(feature, bodies, appearances),
    ),
    toggledIds: [
      ...[...state.bodies.keys()].filter((id) => !bodies.get(id)?.isVisible),
      ...[...state.sketches.keys()].filter(
        (id) => isVisible(features, [], id) && !shownSketchIds.includes(id),
      ),
    ],
  };
}

function convertLook(
  { appearance, material }: FusionLookedBody,
  appearances: FusionAppearance[],
): BodyLook {
  const name = appearance ?? material ?? '';
  const materialId =
    MATERIAL_WORDS.find(([words]) => words.test(name))?.[1] ?? 'plastic';
  const { color } = appearances.find((item) => item.name === appearance) ?? {};

  return withMaterial(color ? { color: toHexadecimal(color) } : {}, materialId);
}

/** A body is described by the feature that creates it. */
function labelBodies(
  feature: Feature,
  bodies: ReadonlyMap<string, FusionLookedBody>,
  appearances: FusionAppearance[],
): Feature {
  const body = bodies.get(feature.id);

  return body
    ? {
        ...feature,
        bodyLooks: { [feature.id]: convertLook(body, appearances) },
        bodyNames: { [feature.id]: body.name },
      }
    : feature;
}

function toHexadecimal(color: number[]): string {
  return `#${color
    .slice(0, 3)
    .map((value) => Math.round(value).toString(16).padStart(2, '0'))
    .join('')}`;
}
