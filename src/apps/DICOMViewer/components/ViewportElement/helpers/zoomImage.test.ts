import { describe, expect, it } from 'vitest';

import { type ViewType } from '../../../interfaces/ViewType';
import { Dataset } from '../../../models/Dataset';
import { DicomFrame } from '../../../models/DicomFrame';
import { Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { getSlices } from '../../../utils/slices';
import { zoomImage } from './zoomImage';

describe('zoomImage', () => {
  const dataset = Dataset.create(
    'zoom',
    Array.from(
      { length: 40 },
      (_, index) =>
        new DicomFrame({
          bitsAllocated: 16,
          columns: 40,
          imageOrientation: [
            [1, 0, 0],
            [0, 1, 0],
          ],
          imagePosition: [0, 0, index],
          photometricInterpretation: 'MONOCHROME2',
          pixelData: new Uint8Array(40 * 40 * 2),
          pixelRepresentation: 1,
          pixelSpacing: [1, 1],
          rows: 40,
          sopInstanceUID: `${index}`,
          windowCenter: 128,
          windowWidth: 256,
        }),
    ),
  );

  function createViewport(viewType: ViewType): Viewport {
    return Viewport.create(dataset, viewType).clone({
      height: 300,
      width: 400,
    });
  }

  it.each(['native', 'coronal', 'oblique', 'bones'] satisfies ViewType[])(
    'keeps the image under the fingers on the %s view',
    (viewType) => {
      const viewport = createViewport(viewType);
      const { index } = getSlices(viewport);
      const point = changePointSpace([90, 70, 0], viewport, dataset);

      zoomImage(viewport, 2, [90, 70], [120, 200]);

      const [x, y] = changePointSpace(point, dataset, viewport);
      expect(x).toBeCloseTo(120);
      expect(y).toBeCloseTo(200);
      expect(viewport.camera.fieldOfView).toBeCloseTo(
        createViewport(viewType).camera.fieldOfView / 2,
      );
      expect(getSlices(viewport).index).toBe(index);
    },
  );

  it('still follows the fingers at the limits of the zoom', () => {
    const viewport = createViewport('axial');
    const { baseFieldOfView } = viewport.camera;

    for (const [factor, zoom] of [
      [100, 5],
      [0.001, 0.3],
    ]) {
      const point = changePointSpace([90, 70, 0], viewport, dataset);
      zoomImage(viewport, factor, [90, 70]);

      const [x, y] = changePointSpace(point, dataset, viewport);
      expect(x).toBeCloseTo(90);
      expect(y).toBeCloseTo(70);
      expect(baseFieldOfView / viewport.camera.fieldOfView).toBeCloseTo(zoom);
    }
  });
});
