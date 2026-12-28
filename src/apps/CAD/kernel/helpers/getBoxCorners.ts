import { type AnyShape } from 'replicad';

import { type Point3 } from '../../types/Feature';

/** Corners of the box around a shape. */
export function getBoxCorners({ boundingBox }: AnyShape): Point3[] {
  const { bounds } = boundingBox;

  return bounds.flatMap(([x]) =>
    bounds.flatMap(([, y]) => bounds.map(([, , z]): Point3 => [x, y, z])),
  );
}
