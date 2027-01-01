import { Vector3 } from 'three';

import { bakeLight, createDirections } from './bakeLight';
import { type VehicleNode } from './createGlb';
import { createParts, FROM_CAD } from './createParts';
import { getBox, type NamedBody } from './createRaceNodes';
import { type MaterialColors } from './materials';
import { removeHiddenTriangles } from './removeHiddenTriangles';

/** What the race moves or draws by itself, around the hub or the first body. */
const NODES: [name: string, bodies: RegExp][] = [
  [
    'steering wheel',
    /^(steering wheel|airbag|paddle|spoke|wheel (buttons|emblem$|heating|keys|middle|roller|shell))/i,
  ],
  ['speed needle', /^speedometer (hub|needle)$/i],
  ['engine needle', /^rev counter (hub|needle)$/i],
  ['display', /^instruments/i],
  ['mirror', /^(inside mirror glass|mirror screen)$/i],
  ['mirror left', /^(camera picture left|mirror glass left)/i],
  ['mirror right', /^(camera picture right|mirror glass right)/i],
];
/** The other ones are as clear as if they were open. */
const TINTED_GLASS = /^(mirror screen|rear (side )?window)/i;
/** Painted outside only. */
const TRIM = {
  color: '#17181a',
  names: /^(rear frame|roof|windscreen frame)/i,
};
/** In metres, for the head to move a bit. */
const EYE_MARGIN = 0.03;

/** Only what the driver can see, with what moves apart. */
export function createCabinNodes(
  bodies: NamedBody[],
  materialColors: MaterialColors,
  floor: Float32Array,
  eye: Vector3,
): VehicleNode[] {
  const groups = Map.groupBy(
    bodies
      .filter(
        ({ look, name }) =>
          look.material !== 'glass' || TINTED_GLASS.test(name),
      )
      .map((body) =>
        TRIM.names.test(body.name)
          ? { ...body, look: { ...body.look, color: TRIM.color } }
          : body,
      ),
    (body) => NODES.find(([, names]) => names.test(body.name))?.[0] ?? 'body',
  );
  const nodes = [...groups].map(([name, group]) => ({
    name,
    parts: createParts(group, materialColors, {
      errorMax: 0.5,
      errorRatio: 0.004,
      glass: name === 'mirror' ? 'mirror' : 'clearGlass',
      normalWeight: 1.2,
    }),
    position:
      name === 'body'
        ? new Vector3()
        : getBox(
            group.find(({ name: part }) => part.endsWith(' hub')) ?? group[0],
          )
            .getCenter(new Vector3())
            .applyMatrix4(FROM_CAD),
  }));
  const parts = nodes.flatMap((node) => node.parts);

  for (const part of parts) {
    if (part.material === 'paint') {
      part.material = 'seenPaint';
    }
  }

  removeHiddenTriangles(
    parts,
    createDirections(24).map((direction) =>
      direction.multiplyScalar(EYE_MARGIN).add(eye),
    ),
  );
  bakeLight(parts, floor, true);

  for (const { geometry } of parts) {
    const { color } = geometry.attributes;

    // The eyes get used to the dark
    for (let vertex = 0; vertex < color.count; vertex++) {
      color.setW(vertex, color.getW(vertex) ** 0.7);
    }
  }

  return nodes;
}
