import { Color, type DataTexture } from 'three';

import { createEnvironment } from '@/apps/CAD/components/RenderDialog/helpers/createEnvironment';

/** The sky, the sun through the windows, and what comes through the door. */
export function createDaylight(): DataTexture {
  const sky = createEnvironment(5, []);
  const sun = createEnvironment(0, [
    { direction: [1, 0.72, 0.5], power: 8200, size: 0.05 },
  ]);
  const door = createEnvironment(0, [
    { direction: [-0.1, 0.26, 1], power: 12, size: 1.1 },
  ]);
  const lights = [
    { color: '#dbe6f2', texture: sky },
    { color: '#ffe6c2', texture: sun },
    { color: '#fff8ee', texture: door },
  ].map(({ color, texture }) => ({
    data: texture.image.data as Float32Array,
    tint: new Color(color).toArray(),
  }));
  const [{ data }] = lights;

  for (let pixel = 0; pixel < data.length; pixel += 4) {
    for (let channel = 0; channel < 3; channel++) {
      data[pixel + channel] = lights.reduce(
        (sum, light) => sum + light.data[pixel + channel] * light.tint[channel],
        0,
      );
    }
  }
  return sky;
}
