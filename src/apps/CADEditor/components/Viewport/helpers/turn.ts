import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

import { type Point3 } from '../../../types/Feature';

/**
 * Turns a body around an axis of the world. The angles are the ones of its
 * successive rotations around X, Y and Z, in degrees.
 */
export function turn(angles: Point3, axis: Point3, degrees: number): Point3 {
  const [startX, startY, startZ] = angles.map(MathUtils.degToRad);
  const rotation = new Quaternion()
    .setFromAxisAngle(new Vector3(...axis), MathUtils.degToRad(degrees))
    .multiply(
      new Quaternion().setFromEuler(new Euler(startX, startY, startZ, 'ZYX')),
    );
  const euler = new Euler().setFromQuaternion(rotation, 'ZYX');
  const [x, y, z] = [euler.x, euler.y, euler.z].map(MathUtils.radToDeg);

  // Two triplets give the same rotation, the closest one does not make the angles jump
  const [closest] = [
    [x, y, z],
    [x + 180, 180 - y, z + 180],
  ]
    .map((triplet) =>
      triplet.map((value, index) => {
        const turns = Math.round((angles[index] - value) / 360);
        return Math.round((value + 360 * turns) * 1e4) / 1e4 + 0;
      }),
    )
    .sort((a, b) => getGap(a, angles) - getGap(b, angles));

  return closest as Point3;
}

function getGap(a: number[], b: number[]): number {
  return a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0);
}
