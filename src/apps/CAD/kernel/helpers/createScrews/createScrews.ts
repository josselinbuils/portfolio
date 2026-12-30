import { cast, type Shape3D, Transformation } from 'replicad';

import { getPartName } from '../../../utils/fasteners';
import { add, cross } from '../../../utils/plane';
import { type Frame } from '../../../utils/screwPlan/obstacles';
import { type PlacedPart } from '../../../utils/screwPlan/placeParts';
import { type ScrewsPlan } from '../../../utils/screwPlan/planScrews';
import { type MovableShape } from '../assemble';
import { meshShape } from '../meshShape';
import { moveMesh } from '../moveMesh';
import { createFastener } from './createFastener';

/** The parts that were already made, by name and size. */
const fasteners = new Map<string, Shape3D>();

/** The bodies that a step adds, by id, with their names. */
export function createScrews(
  { screws }: ScrewsPlan,
  featureId: string,
): Map<string, { name: string; solid: Shape3D }> {
  const solids = new Map<string, { name: string; solid: Shape3D }>();

  screws.forEach(({ frame, parts }, index) =>
    parts.forEach((part) => {
      const { kind } = part;
      const number = index > 0 ? `/${index + 1}` : '';
      const id =
        kind === 'screw'
          ? `${featureId}${number}`
          : `${featureId}/${kind}${index + 1}`;

      solids.set(solids.has(id) ? `${id}b` : id, {
        name: getPartName(part),
        solid: placeFastener(part, frame),
      });
    }),
  );
  return solids;
}

function placeFastener(
  part: PlacedPart,
  { direction, origin, x }: Frame,
): Shape3D {
  const { angle = 0, position, ...fastener } = part;
  const key = JSON.stringify(fastener);
  const shape = fasteners.get(key) ?? createFastener(fastener);
  const transformation = new Transformation().coordSystemChange(
    {
      origin: add(origin, direction, position),
      xDir: add(
        add([0, 0, 0], x, Math.cos(angle)),
        cross(direction, x),
        Math.sin(angle),
      ),
      zDir: direction,
    },
    'reference',
  );
  const place = <Type extends MovableShape>(item: Type) =>
    cast(transformation.transform(item.wrapped)) as unknown as Type;
  const copy = place(shape);

  // Meshed once, like it is made once
  fasteners.set(key, shape);
  meshShape(shape);
  moveMesh(shape, copy, place);
  transformation.delete();

  return copy;
}
