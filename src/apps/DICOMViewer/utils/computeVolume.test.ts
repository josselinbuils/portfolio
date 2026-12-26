import { describe, expect, it } from 'vitest';

import { Dataset } from '../models/Dataset';
import { DicomFrame } from '../models/DicomFrame';

describe('computeVolume', () => {
  it('follows the axes of a sagittal scan', () => {
    const frames = Array.from(
      { length: 41 },
      (_, index) =>
        new DicomFrame({
          bitsAllocated: 16,
          columns: 5,
          imageOrientation: [
            [0, 1, 0],
            [0, 0, -1],
          ],
          imagePosition: [40 - 2 * index, -10, 20],
          photometricInterpretation: 'MONOCHROME2',
          pixelData: new Uint8Array(30),
          pixelRepresentation: 1,
          pixelSpacing: [3, 0.5],
          rows: 3,
          sopInstanceUID: `${index}`,
        }),
    );
    const { volume } = Dataset.create('sagittal', frames);

    expect(volume!.dimensionsMm).toEqual([2.5, 9, 82]);
    expect([...volume!.corners.x0y0z0]).toEqual([40, -10, 20]);
    expect([...volume!.corners.x1y1z1]).toEqual([-40, -8, 14]);
    expect([...volume!.center]).toEqual([0, -9, 17]);
  });
});
