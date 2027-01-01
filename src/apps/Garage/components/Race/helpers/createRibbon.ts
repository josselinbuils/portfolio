import { BufferGeometry, type Color, Float32BufferAttribute } from 'three';

import { CIRCUIT } from '../engine/circuit';
import { getHeight } from './getHeight';

export type RibbonOptions = {
  /** Each stride then has a single one. */
  getColor?: (distance: number) => Color;
  /** Of its points across the road: to the right, and above the ground. */
  offsets: [number, number][];
  /** From the line, in metres. All around by default. */
  range?: [number, number];
  /** Between two rows of points, in metres. */
  stride?: number;
  /** Covered by one picture along the road, in metres. */
  textureLength?: number;
};

/** A surface that follows the track. */
export function createRibbon({
  getColor,
  offsets,
  range: [start, end] = [0, CIRCUIT.length],
  stride = 2,
  textureLength = 1,
}: RibbonOptions): BufferGeometry {
  const strideCount = Math.round((end - start) / stride);
  const isForward = offsets[0][0] < offsets.at(-1)![0];
  const colors: number[] = [];
  const indices: number[] = [];
  const positions: number[] = [];
  const uvs: number[] = [];

  const addRow = (step: number, color?: Color) => {
    const distance = start + ((end - start) * step) / strideCount;

    offsets.forEach(([offset, height], index) => {
      const { x, z } = CIRCUIT.getPlace({ distance, offset });
      positions.push(x, getHeight(x, z) + height, z);
      uvs.push(index / (offsets.length - 1), distance / textureLength);

      if (color) {
        colors.push(color.r, color.g, color.b);
      }
    });
  };

  for (let step = 0; step < strideCount; step++) {
    const color = getColor?.(
      start + ((end - start) * (step + 0.5)) / strideCount,
    );

    if (color || step === 0) {
      addRow(step, color);
    }
    const row = positions.length / 3 - offsets.length;
    addRow(step + 1, color);

    for (let index = 0; index < offsets.length - 1; index++) {
      const [a, b] = isForward ? [index, index + 1] : [index + 1, index];
      const next = offsets.length;
      indices.push(
        row + a,
        row + b,
        row + next + a,
        row + b,
        row + next + b,
        row + next + a,
      );
    }
  }
  const geometry = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('uv', new Float32BufferAttribute(uvs, 2))
    .setIndex(indices);

  if (getColor) {
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  }
  geometry.computeVertexNormals();

  return geometry;
}
