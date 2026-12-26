import { describe, expect, it } from 'vitest';

import { type ViewType } from '../interfaces/ViewType';
import { Dataset } from '../models/Dataset';
import { DicomFrame } from '../models/DicomFrame';
import { Viewport } from '../models/Viewport';
import { V } from './math/Vector';
import { getSlices, moveToPosition, moveToSlice } from './slices';
import { switchViewType } from './switchViewType';

describe('slices', () => {
  // 41 slices of 4 x 4 voxels, from z = 10 to z = 50
  function createViewport(viewType: ViewType): Viewport {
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
    return Viewport.create(Dataset.create('slices', dicomFrames), viewType);
  }

  it('gives the slice of the camera in its direction', () => {
    expect(getSlices(createViewport('axial'))).toEqual({
      count: 41,
      index: 20,
      spacing: 1,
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

  describe('when the view changes', () => {
    it('keeps the contrast, the colors and the slice of each direction', () => {
      const axial = createViewport('axial');
      const properties = {
        lutComponents: [{ color: [255, 0, 0], end: 256, id: '0', start: 0 }],
        windowCenter: 400,
        windowWidth: 1800,
      };
      Object.assign(axial, properties);
      moveToSlice(axial, 15);

      const coronal = switchViewType(axial, 'coronal');
      expect(coronal).toMatchObject(properties);
      moveToSlice(coronal, 3);

      const xray = switchViewType(coronal, 'xray');
      for (const viewType of ['axial', 'native'] as const) {
        expect(getSlices(switchViewType(xray, viewType)).index).toBe(15);
      }
      const newAxial = switchViewType(switchViewType(xray, 'oblique'), 'axial');
      expect(newAxial).toMatchObject(properties);
      expect(getSlices(newAxial).index).toBe(15);
      expect(getSlices(switchViewType(newAxial, 'coronal')).index).toBe(3);
    });

    it('cuts through the center of a panned slice', () => {
      const axial = createViewport('axial');
      const { camera } = axial;
      camera.lookPoint = V(camera.lookPoint).add([0, 1.5, 0]);
      camera.eyePoint = V(camera.eyePoint).add([0, 1.5, 0]);

      expect(getSlices(switchViewType(axial, 'coronal')).index).toBe(3);
    });

    it('goes back to the last 3D view with its angle', () => {
      const xray = createViewport('xray');
      const { camera } = xray;
      camera.eyePoint = V(camera.lookPoint).add([1, 0, 0]);
      const axial = switchViewType(xray, 'axial');

      expect(switchViewType(axial, 'xray')).toBe(xray);
      expect(switchViewType(axial, 'bones').camera).toBe(camera);
    });

    it('resets a view asked again', () => {
      const axial = createViewport('axial');
      axial.windowWidth = 1800;
      moveToSlice(axial, 15);
      const newAxial = switchViewType(axial, 'axial');

      expect(newAxial.windowWidth).toBe(256);
      expect(getSlices(newAxial).index).toBe(20);
    });
  });
});
