import { describe, expect, it } from 'vitest';

import { Dataset } from '../models/Dataset';
import { DicomFrame } from '../models/DicomFrame';
import { Viewport } from '../models/Viewport';
import { getSlices, moveToPosition, moveToSlice } from './slices';

describe('slices', () => {
  // 41 slices of 4 x 4 voxels, from z = 10 to z = 50
  function createViewport(viewType: 'axial' | 'coronal'): Viewport {
    const dicomFrames = Array.from(
      { length: 41 },
      (_, index) =>
        new DicomFrame({
          bitsAllocated: 16,
          columns: 4,
          imageOrientation: [
            [1, 0, 0],
            [0, 1, 0],
          ],
          imagePosition: [0, 0, 10 + index],
          photometricInterpretation: 'MONOCHROME2',
          pixelData: new Uint8Array(32),
          pixelRepresentation: 1,
          pixelSpacing: [1, 1],
          rows: 4,
          sopInstanceUID: `${index}`,
          windowCenter: 128,
          windowWidth: 256,
        }),
    );
    return Viewport.create(
      Dataset.create('slices', dicomFrames),
      viewType,
      'JavaScript',
    );
  }

  it('gives the slice of the camera in its direction', () => {
    expect(getSlices(createViewport('axial'))).toEqual({
      count: 41,
      index: 20,
    });
    expect(getSlices(createViewport('coronal')).count).toBe(4);
  });

  it('moves to a slice without changing the angle nor the pan', () => {
    const viewport = createViewport('axial');
    const [x, y] = viewport.camera.lookPoint;

    moveToSlice(viewport, 15);

    expect(getSlices(viewport).index).toBe(15);
    expect([...viewport.camera.lookPoint]).toEqual([x, y, 25]);
    expect([...viewport.camera.getDirection()]).toEqual([0, 0, 1]);
  });

  it('stays in the dataset', () => {
    const viewport = createViewport('axial');

    moveToSlice(viewport, 60);
    expect(viewport.camera.lookPoint[2]).toBe(50);

    moveToPosition(viewport, -50);
    expect(viewport.camera.lookPoint[2]).toBe(10);
  });
});
