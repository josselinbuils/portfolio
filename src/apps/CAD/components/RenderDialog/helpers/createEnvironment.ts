import {
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  LinearFilter,
  MathUtils,
  RGBAFormat,
  Vector3,
} from 'three';

import { getLampAxes } from './getLampAxes';
import { getLamps, type Studio } from './studios';

const HEIGHT = 512;
/** Of the soft edge of the lamps, compared to them. */
const SOFTNESS = 0.12;
const WIDTH = 1024;

/** All the light of a studio, as it is seen from the model. */
export function createEnvironment(studio: Studio): DataTexture {
  const data = new Float32Array(WIDTH * HEIGHT * 4).fill(1);
  const lamps = getLamps(studio).map((lamp) => ({
    ...lamp,
    ...getLampAxes(lamp),
  }));
  const direction = new Vector3();

  for (let row = 0; row < HEIGHT; row++) {
    const elevation = ((row + 0.5) / HEIGHT - 0.5) * Math.PI;

    for (let column = 0; column < WIDTH; column++) {
      const angle = ((column + 0.5) / WIDTH - 0.5) * 2 * Math.PI;
      direction.set(
        Math.cos(elevation) * Math.cos(angle),
        Math.sin(elevation),
        Math.cos(elevation) * Math.sin(angle),
      );
      let light = studio.ambient * (0.55 + 0.45 * Math.max(direction.y, -0.3));

      for (const { normal, power, size, x, y } of lamps) {
        const distance = direction.dot(normal);

        if (distance > 0) {
          const position = Math.max(
            Math.abs(direction.dot(x)),
            Math.abs(direction.dot(y)),
          );
          light +=
            power *
            (1 -
              MathUtils.smoothstep(
                position / distance / size,
                1 - SOFTNESS,
                1,
              ));
        }
      }
      data.fill(
        light,
        4 * (row * WIDTH + column),
        4 * (row * WIDTH + column) + 3,
      );
    }
  }
  const texture = new DataTexture(data, WIDTH, HEIGHT, RGBAFormat, FloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;

  return texture;
}
