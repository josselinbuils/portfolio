import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { frameCamera } from './frameCamera';

describe('frameCamera', () => {
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 9 + 4, y * 2 - 3, z * 5])),
  );

  it.each([
    { aspect: 1.6, direction: [0.5, 0.6, 0.6], name: 'from a corner' },
    { aspect: 1.6, direction: [0, 0, 1], name: 'from the front' },
    { aspect: 0.5, direction: [0.01, 1, 0], name: 'from above, on a phone' },
  ])('shows everything, as large as possible $name', (view) => {
    const camera = new PerspectiveCamera(20, view.aspect, 1, 1000);
    camera.position.fromArray(view.direction);
    camera.lookAt(0, 0, 0);
    const { quaternion } = camera.clone();
    const transform = new Matrix4().makeScale(2, 2, 2);

    const target = frameCamera(
      camera,
      [new Float32Array(corners.flat())],
      transform,
    );
    camera.updateMatrixWorld();

    const seen = corners.map((corner) =>
      new Vector3().fromArray(corner).applyMatrix4(transform).project(camera),
    );
    const [width, height] = (['x', 'y'] as const).map((axis) =>
      Math.max(...seen.map((point) => Math.abs(point[axis]))),
    );
    expect(Math.max(width, height)).toBeCloseTo(1 / 1.22, 2);
    expect(target.project(camera).x).toBeCloseTo(0);
    expect(camera.quaternion.angleTo(quaternion)).toBeCloseTo(0);
  });
});
