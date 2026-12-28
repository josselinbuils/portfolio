import { makeCylinder, measureVolume, type Shape3D } from 'replicad';

import { type Point2 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { add, planeToWorld } from '../../../utils/plane';
import { FeatureError } from '../FeatureError';
import { meshShape } from '../meshShape';
import { combineShapes } from '../runBoolean';
import { placePins } from './placePins';
import { SLICE_GAP, sliceMesh } from './sliceMesh';

/** Around the hole of a pin. */
const MIN_WALL = 1.2;
/** Of the part of a pin that is in each half, for its diameter. */
const DEPTH_RATIO = 1.5;

export type PinOptions = { gap: number; pin: number; plane: Plane };

/** Creates the pins that hold both halves of a body, and their holes. */
export function createPins(
  body: Shape3D,
  { gap, pin, plane }: PinOptions,
): { holes: Shape3D[]; pins: Shape3D[] } {
  const radius = pin / 2;
  const depth = DEPTH_RATIO * pin;
  const holeDepth = depth + gap;
  const wall = gap + MIN_WALL;
  const slices = [SLICE_GAP, depth / 2, holeDepth]
    .flatMap((height) => [-height, height])
    .map((height) => sliceMesh(meshShape(body), plane, height));
  const { maxRadius, points } = placePins(slices, radius + wall);

  if (!points) {
    const largest = Math.floor(20 * (maxRadius - wall)) / 10;
    throw new FeatureError(
      largest >= 1
        ? `There is no room for pins of ${pin} mm there. Try ${largest} mm.`
        : 'There is no room for pins there. Cut the body at another height.',
    );
  }
  const create = (point: Point2, size: number, length: number) =>
    makeCylinder(
      size,
      2 * length,
      add(planeToWorld(plane, point), plane.normal, -length),
      plane.normal,
    );
  const holes = points.map((point) => create(point, radius + gap, holeDepth));

  // Something may be there between the slices
  if (
    holes.some(
      (hole) =>
        measureVolume(combineShapes(hole, body, 'cut', { simplify: false })) >
        1e-6,
    )
  ) {
    throw new FeatureError(
      'There is no room for pins there. Cut the body at another height.',
    );
  }
  return { holes, pins: points.map((point) => create(point, radius, depth)) };
}
