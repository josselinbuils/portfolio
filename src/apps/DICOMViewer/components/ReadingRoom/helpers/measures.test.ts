import { describe, expect, it } from 'vitest';

import { Dataset } from '../../../models/Dataset';
import { DicomFrame } from '../../../models/DicomFrame';
import { Viewport } from '../../../models/Viewport';
import { moveToSlice } from '../../../utils/slices';
import { startMeasure } from '../../../utils/tools/startMeasure';
import { getRenderingProperties } from '../../ViewportElement/renderers/utils/getRenderingProperties';
import { getLength, isOnSlice } from './measures';

describe('measures', () => {
  // 3 slices of 20 mm x 80 mm
  function createViewport(pixelSpacing?: number[]): Viewport {
    const frames = Array.from(
      { length: 3 },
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
          pixelData: new Uint8Array(40 * 80 * 2),
          pixelRepresentation: 1,
          pixelSpacing,
          rows: 80,
          sopInstanceUID: `${index}`,
          windowCenter: 128,
          windowWidth: 256,
        }),
    );
    return Viewport.create(Dataset.create('measures', frames), 'native').clone({
      height: 960,
      width: 1200,
    });
  }

  function measure(viewport: Viewport, width: number, height: number) {
    startMeasure(viewport, {
      clientX: 0,
      clientY: 0,
      offsetX: 600,
      offsetY: 480,
    } as MouseEvent)({ clientX: width, clientY: height } as MouseEvent);

    return viewport.dataset.selectedMeasure!;
  }

  it('gives the size of the image, whatever the shape of its pixels', () => {
    const viewport = createViewport([1, 0.5]);
    const { dataset } = viewport;
    const { imageHeight, imageWidth } =
      getRenderingProperties(viewport)!.viewportSpace;

    expect(getLength(measure(viewport, imageWidth, 0), dataset)).toBe(
      '2.00 cm',
    );
    expect(getLength(measure(viewport, 0, imageHeight), dataset)).toBe(
      '8.00 cm',
    );
    expect(getLength(measure(viewport, imageWidth / 4, 0), dataset)).toBe(
      '5.0 mm',
    );
  });

  it('counts the pixels when their size is unknown', () => {
    const viewport = createViewport();
    const { imageWidth } = getRenderingProperties(viewport)!.viewportSpace;

    expect(getLength(measure(viewport, imageWidth, 0), viewport.dataset)).toBe(
      '40 px',
    );
  });

  it('stays on its slice', () => {
    const viewport = createViewport([1, 1]);
    const line = measure(viewport, 100, 0);
    expect(isOnSlice(line, viewport)).toBe(true);

    moveToSlice(viewport, 2);
    expect(isOnSlice(line, viewport)).toBe(false);

    moveToSlice(viewport, 1);
    expect(isOnSlice(line, viewport)).toBe(true);
  });
});
