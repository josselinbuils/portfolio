import { describe, expect, it } from 'vitest';

import { type ViewType } from '../interfaces/ViewType';
import { changePointSpace } from '../utils/changePointSpace';
import { Dataset } from './Dataset';
import { DicomFrame } from './DicomFrame';
import { Viewport } from './Viewport';

describe('Viewport', () => {
  const ROWS = 40;

  // Slices of 80 x 40 mm
  const dataset = Dataset.create(
    'viewport',
    Array.from(
      { length: 60 },
      (_, index) =>
        new DicomFrame({
          bitsAllocated: 16,
          columns: 2 * ROWS,
          imageOrientation: [
            [1, 0, 0],
            [0, 1, 0],
          ],
          imagePosition: [0, 0, index],
          photometricInterpretation: 'MONOCHROME2',
          pixelData: new Uint8Array(2 * ROWS * ROWS * 2),
          pixelRepresentation: 1,
          pixelSpacing: [1, 1],
          rows: ROWS,
          sopInstanceUID: `${index}`,
          windowCenter: 128,
          windowWidth: 256,
        }),
    ),
  );

  function createViewport(
    viewType: ViewType,
    [width, height]: number[],
  ): Viewport {
    return Viewport.create(dataset, viewType).clone({ height, width });
  }

  describe.each(['native', 'axial', 'bones', 'sagittal'] satisfies ViewType[])(
    'on the %s view',
    (viewType) => {
      it.each([
        [1200, 700],
        [390, 800],
        [800, 340],
      ])('shows everything at first in %i x %i pixels', (...size) => {
        const viewport = createViewport(viewType, size);
        const corners = Object.values(dataset.volume!.corners).map((corner) =>
          changePointSpace(corner, dataset, viewport),
        );

        for (const [axis, length] of size.entries()) {
          const positions = corners.map((corner) => corner[axis]);

          expect(Math.min(...positions)).toBeGreaterThanOrEqual(-1);
          expect(Math.max(...positions)).toBeLessThanOrEqual(length + 1);
        }
      });
    },
  );

  it('only depends on the height when the width is enough', () => {
    const viewport = createViewport('axial', [1200, 480]);

    expect(viewport.getPixelSize()).toBeCloseTo((1.2 * ROWS) / 480);
    expect(viewport.getImageZoom()).toBeCloseTo(10);
  });
});
