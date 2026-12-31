import type { Geom_Surface } from 'replicad-opencascadejs';

import { getOC, type Shape3D } from 'replicad';

import { type KernelState } from './applyFeature';
import { getHashCode } from './getHashCode';
import { type TimelineStep } from './rebuildTimeline';

/** Two handles of the same surface are aliases, which the types leave out. */
type Surface = Geom_Surface & { isAliasOf: (other: Geom_Surface) => boolean };

/**
 * Finds the fillet or the chamfer that made a face of the final bodies. The
 * operations trim the faces but keep their surface, except the moves and the scales.
 */
export function findRounding(
  steps: TimelineStep<KernelState>[],
  bodyId: string,
  faceHashCode: number,
): string | undefined {
  const body = steps.at(-1)?.state.bodies.get(bodyId);
  const index =
    body?.faces.findIndex(
      ({ wrapped }) => getHashCode(wrapped) === faceHashCode,
    ) ?? -1;

  if (!body || index < 0) {
    return;
  }
  let surface = getSurfaces(body)[index];

  for (let position = steps.length - 1; position > 0; position--) {
    const { feature, state } = steps[position];
    const previousBodies = steps[position - 1].state.bodies;

    if (feature.type === 'move' || feature.type === 'scale') {
      const [movedId, movedBody] =
        [...state.bodies].find(
          ([, shape]) => findSurface(shape, surface) >= 0,
        ) ?? [];
      const previousBody = movedId && previousBodies.get(movedId);

      // The faces of the body stay in the same order
      if (previousBody) {
        surface = getSurfaces(previousBody)[findSurface(movedBody, surface)];
      }
    } else if (
      [...previousBodies.values()].every(
        (previousBody) => findSurface(previousBody, surface) < 0,
      )
    ) {
      return feature.type === 'chamfer' || feature.type === 'fillet'
        ? feature.id
        : undefined;
    }
  }
}

function findSurface(body: Shape3D | undefined, surface: Surface): number {
  return body
    ? getSurfaces(body).findIndex((other) => other.isAliasOf(surface))
    : -1;
}

function getSurfaces({ faces }: Shape3D): Surface[] {
  const { BRep_Tool, TopLoc_Location } = getOC();
  const location = new TopLoc_Location();
  const surfaces = faces.map(
    ({ wrapped }) => BRep_Tool.Surface(wrapped, location) as Surface,
  );
  location.delete();

  return surfaces;
}
