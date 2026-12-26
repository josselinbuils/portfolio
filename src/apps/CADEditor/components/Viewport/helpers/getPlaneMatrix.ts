import { Matrix4, Vector3 } from 'three';

import { type Plane } from '../../../types/Model';
import { getPlaneAxes } from '../../../utils/plane';

/** Puts what is drawn on the horizontal plane on another one. */
export function getPlaneMatrix(plane: Plane): Matrix4 {
  const { x, y } = getPlaneAxes(plane);

  return new Matrix4()
    .makeBasis(
      new Vector3(...x),
      new Vector3(...y),
      new Vector3(...plane.normal),
    )
    .setPosition(...plane.origin);
}
