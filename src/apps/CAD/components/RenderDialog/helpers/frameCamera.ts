import {
  MathUtils,
  type Matrix4,
  type PerspectiveCamera,
  Vector3,
} from 'three';

/** Room around the model, compared to it. */
const MARGIN = 1.22;

/**
 * Moves the camera to the closest place where it sees all the points, without
 * turning it. Returns what is in the middle of the picture, as far as the points.
 */
export function frameCamera(
  camera: PerspectiveCamera,
  points: Float32Array[],
  transform: Matrix4,
): Vector3 {
  camera.updateMatrix();
  const [x, y, back] = [0, 1, 2].map((column) =>
    new Vector3().setFromMatrixColumn(camera.matrix, column),
  );
  const slopeY = Math.tan(MathUtils.degToRad(camera.fov) / 2) / MARGIN;
  const slopeX = slopeY * camera.aspect;
  // Sides of the smallest pyramid around the points, then their depths
  let bottom = -Infinity;
  let left = -Infinity;
  let right = -Infinity;
  let top = -Infinity;
  let far = Infinity;
  let near = -Infinity;
  const point = new Vector3();

  for (const values of points) {
    for (let index = 0; index < values.length; index += 3) {
      point.fromArray(values, index).applyMatrix4(transform);
      const pointX = point.dot(x);
      const pointY = point.dot(y);
      const depth = point.dot(back);

      bottom = Math.max(bottom, slopeY * depth - pointY);
      left = Math.max(left, slopeX * depth - pointX);
      right = Math.max(right, slopeX * depth + pointX);
      top = Math.max(top, slopeY * depth + pointY);
      far = Math.min(far, depth);
      near = Math.max(near, depth);
    }
  }
  const position = Math.max(
    (left + right) / (2 * slopeX),
    (bottom + top) / (2 * slopeY),
  );
  const target = new Vector3()
    .addScaledVector(x, (right - left) / 2)
    .addScaledVector(y, (top - bottom) / 2)
    .addScaledVector(back, (far + near) / 2);
  camera.position
    .copy(target)
    .addScaledVector(back, position - (far + near) / 2);

  return target;
}
