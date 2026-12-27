import {
  getOC,
  measureShapeSurfaceProperties,
  measureShapeVolumeProperties,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { type KernelState } from '../applyFeature';

/** Of the axes that a shape is spread around differently from another one. */
const DIRECTIONS: Point3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 1, 0],
  [0, 1, 1],
  [1, 0, 1],
];
/** Relative, about what the kernel guarantees for the curved faces. */
const TOLERANCE = 1e-6;

const cache = new WeakMap<Shape3D, number[]>();

/**
 * Whether two timelines end with the same bodies. Two shapes with the same
 * volume, area, bounds, centers and moments are not different by chance.
 */
export function haveSameBodies(a: KernelState, b: KernelState): boolean {
  return (
    a.bodies.size === b.bodies.size &&
    [...a.bodies].every(([id, body]) => {
      const other = b.bodies.get(id);

      return other !== undefined && areSameShapes(body, other);
    })
  );
}

function areSameShapes(a: Shape3D, b: Shape3D): boolean {
  if (a === b) {
    return true;
  }
  const others = measure(b);

  return measure(a).every(
    (value, index) =>
      Math.abs(value - others[index]) <=
      TOLERANCE * Math.max(1, Math.abs(value)),
  );
}

/** Lengths, so that all the values have about the same size. */
function measure(shape: Shape3D): number[] {
  const known = cache.get(shape);

  if (known) {
    return known;
  }
  const { gp_Ax1, gp_Dir, gp_Pnt } = getOC();
  const volumeProperties = measureShapeVolumeProperties(shape);
  const surfaceProperties = measureShapeSurfaceProperties(shape);
  const values = [
    Math.cbrt(volumeProperties.volume),
    Math.sqrt(surfaceProperties.area),
    ...shape.boundingBox.bounds.flat(),
    ...[volumeProperties, surfaceProperties].flatMap((properties) => [
      ...properties.centerOfMass,
      ...DIRECTIONS.map((direction) => {
        const origin = new gp_Pnt(0, 0, 0);
        const vector = new gp_Dir(...direction);
        const axis = new gp_Ax1(origin, vector);
        const radius = properties.wrapped.RadiusOfGyration(axis);
        [axis, vector, origin].forEach((item) => item.delete());

        return radius;
      }),
    ]),
  ];
  volumeProperties.delete();
  surfaceProperties.delete();
  cache.set(shape, values);

  return values;
}
