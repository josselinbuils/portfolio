import { type Shape3D } from 'replicad';

import { type Point3 } from '../../types/Feature';
import { type Pivot } from '../../types/Model';

type Bounds = Shape3D['boundingBox']['bounds'];

/** Long enough to find to be kept while a body is dragged. */
const allBounds = new WeakMap<Shape3D, Bounds>();

/** Center and size of what is around all the bodies. */
export function getPivot(bodies: Shape3D[]): Pivot {
  const bounds = bodies.map(getBounds);
  const [min, max] = [Math.min, Math.max].map((select, side) =>
    [0, 1, 2].map((axis) => select(...bounds.map((box) => box[side][axis]))),
  );

  return {
    center: min.map((value, axis) => (value + max[axis]) / 2) as Point3,
    radius: Math.hypot(...min.map((value, axis) => max[axis] - value)) / 2,
  };
}

function getBounds(body: Shape3D): Bounds {
  const bounds = allBounds.get(body) ?? body.boundingBox.bounds;
  allBounds.set(body, bounds);

  return bounds;
}
