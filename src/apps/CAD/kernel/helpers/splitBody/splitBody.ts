import { measureVolume, type Shape3D } from 'replicad';

import { type FeatureOf } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { FeatureError } from '../FeatureError';
import { combineShapes, isValid, runBoolean } from '../runBoolean';
import { createBlock, getPointHeight, getReach } from './blocks';
import { createLip, type Lip } from './createLip';
import { createPins } from './createPins';

const PRECISION = 1e-6;

export type SplitOptions = Pick<
  FeatureOf<'lid'>,
  'gap' | 'join' | 'lip' | 'pin'
> & {
  /** Where the body is cut. The lid is on the side that its normal points to. */
  plane: Plane;
};

/** Gives the box and its lid, then the pins that hold them if any. */
export function splitBody(body: Shape3D, options: SplitOptions): Shape3D[] {
  const { join, plane } = options;
  const reach = getReach(body);
  const [lower, upper] = [
    createBlock(body, plane, -reach, 0),
    createBlock(body, plane, 0, reach),
  ];
  const { holes, pins } =
    join === 'pins' ? createPins(body, options) : { holes: [], pins: [] };
  const halves = [upper, lower].map((half) =>
    runBoolean(body, [half, ...holes], 'cut'),
  );
  const parts =
    join === 'lip'
      ? addLip(body, halves[0], lower, createLip(body, options), plane)
      : halves;

  if (
    parts.some(
      ({ solids }, index) => solids.length > halves[index].solids.length,
    )
  ) {
    throw new FeatureError(
      'A piece of the lip would come loose. Cut the body at another height.',
    );
  }
  if (!parts.every((part) => isValid(part) && measureVolume(part) > 0)) {
    throw new Error('A part is not valid.');
  }
  return [...parts, ...pins];
}

/** What stands in the box under the cut stays there, even where the lip goes. */
function addLip(
  body: Shape3D,
  lowerHalf: Shape3D,
  lower: Shape3D,
  { solids, space }: Lip,
  plane: Plane,
): Shape3D[] {
  const box = runBoolean(lowerHalf, space, 'cut');
  const lid = runBoolean(
    body,
    combineShapes(lower, solids, 'cut', { simplify: false }),
    'cut',
  );
  const isUnder = ({ edges }: Shape3D) =>
    edges.every((edge) =>
      [0, 0.5, 1].every(
        (position) =>
          getPointHeight(edge.pointAt(position).toTuple(), plane) < PRECISION,
      ),
    );
  const looseParts = lid.solids.filter(isUnder);

  if (looseParts.length === 0) {
    return [box, lid];
  }
  const standing = combineShapes(body, space, 'intersect', { simplify: false });

  return [
    runBoolean(box, standing.solids.filter(isUnder), 'join'),
    runBoolean(lid, looseParts, 'cut'),
  ];
}
