import { Vector3 } from 'three';

import { HONDA } from './cabin/honda/honda';
import { MAZDA } from './cabin/mazda/mazda';
import { mergeParts } from './cabin/shapes';
import { type VehicleNode } from './createGlb';
import { createParts } from './createParts';
import { type NamedBody } from './createRaceNodes';
import { CLEAR, createWindscreen } from './createWindscreen';
import { CABIN_MATERIALS, MATERIAL_COLORS } from './materials';

/** What is made by code, and what it changes in the bodies of the project, by vehicle. */
const CABINS: Record<
  string,
  {
    createNodes: (bodies: NamedBody[]) => VehicleNode[];
    prepare: (bodies: NamedBody[]) => NamedBody[];
    replaced: RegExp;
  }
> = { honda: HONDA, mazda: MAZDA };
/** The bodies of the projects that are not in `body`: what the race moves or draws by itself, and the glass. */
const NODES: [name: string, bodies: RegExp][] = [
  ['steering wheel', /^(paddle|wheel shell)/i],
  ['mirror left', /^mirror glass left/i],
  ['mirror right', /^mirror glass right/i],
  ['windscreen', /^windscreen$/i],
];
/** Painted outside only. */
const TRIM = {
  color: '#17181a',
  names: /^(rear frame|roof)/i,
};

/** The inside of a car, and what is around, with what moves apart. */
export function createCabinNodes(
  id: string,
  bodies: NamedBody[],
): VehicleNode[] {
  const { createNodes, prepare, replaced } = CABINS[id];
  const made = createNodes(bodies);
  const kept = prepare(bodies.filter(({ name }) => !replaced.test(name)));
  const groups = Map.groupBy(
    kept.map((body) => {
      const [material] =
        CABIN_MATERIALS[id].find(([, names]) => names.test(body.name)) ?? [];
      const color = TRIM.names.test(body.name) ? TRIM.color : body.look.color;

      return {
        ...body,
        look: {
          ...body.look,
          color: material === 'windscreen' ? CLEAR : color,
        },
        material,
      };
    }),
    ({ name }) => NODES.find(([, names]) => names.test(name))?.[0] ?? 'body',
  );
  const createNodeParts = (name: string, group: NamedBody[]) => {
    const parts = createParts(group, MATERIAL_COLORS[id], {
      errorMax: 0.5,
      errorRatio: 0.004,
      normalWeight: 1.2,
    });
    for (const part of parts) {
      if (part.material === 'paint') {
        part.material = 'seenPaint';
      }
    }
    return name === 'windscreen' ? parts.map(createWindscreen) : parts;
  };

  const nodes = [...groups].map(([name, group]) => {
    const own = made.filter((node) => node.name === name);

    return {
      name,
      parts: mergeParts([
        ...createNodeParts(name, group),
        ...own.flatMap(({ parts }) => parts),
      ]),
      position: own.at(0)?.position ?? new Vector3(),
    };
  });

  return [
    ...nodes,
    ...made
      .filter(({ name }) => !groups.has(name))
      .map((node) => ({ ...node, parts: mergeParts(node.parts) })),
  ];
}
