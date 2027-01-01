import { MathUtils, type Mesh, NoColorSpace, PlaneGeometry } from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

import { createPart } from './parts';
import { draw } from './textures';

const COLOR = [161, 154, 143];
/** Between the joints, in decimetres. */
const SLAB_SIZE = 44;
/** Of the textures, in decimetres. */
const SPAN = 260;
const SIZE = 1536;

/** Waxed concrete, that shines more in some places. */
export function createFloor(): Mesh {
  const colors = new ImageData(SIZE, SIZE);
  const roughness = new ImageData(SIZE, SIZE);
  const noise = new ImprovedNoise();
  const getNoise = (x: number, y: number, scale: number) =>
    [1, 2, 4, 8, 16].reduce(
      (sum, octave) =>
        sum +
        (0.45 / octave) *
          noise.noise(
            (x / SIZE) * scale * octave,
            (y / SIZE) * scale * octave,
            scale + 0.5,
          ),
      0.5,
    );

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const index = 4 * (y * SIZE + x);
      const detail = getNoise(x, y, 48);
      const dryness = MathUtils.smoothstep(getNoise(x, y, 3), 0.42, 0.66);
      const light =
        (0.6 + 0.5 * detail + 0.16 * (Math.random() - 0.5) * dryness) *
        (0.72 + 0.28 * dryness);

      colors.data.set([...COLOR.map((value) => value * light), 255], index);
      // The green channel is the one that is read
      roughness.data.set(
        [0, 255 * (0.24 + 0.38 * dryness * (0.52 + 0.6 * detail)), 0, 255],
        index,
      );
    }
  }
  const map = draw(SIZE, SIZE, (context) => {
    context.putImageData(colors, 0, 0);
    context.fillStyle = 'rgb(58 55 51 / 55%)';

    for (let joint = -2; joint <= 2; joint++) {
      const position = (0.5 + (joint * SLAB_SIZE) / SPAN) * SIZE;
      context.fillRect(position, 0, 1.5, SIZE);
      context.fillRect(0, position, SIZE, 1.5);
    }
  });
  const roughnessMap = draw(SIZE, SIZE, (context) =>
    context.putImageData(roughness, 0, 0),
  );
  roughnessMap.colorSpace = NoColorSpace;

  // Goes on outside
  return createPart(
    new PlaneGeometry(3 * SPAN, 3 * SPAN),
    [0, 0, 0],
    { map, repeat: [3, 3], roughness: 1, roughnessMap },
    [-Math.PI / 2, 0, 0],
  );
}
