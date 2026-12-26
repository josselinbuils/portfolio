import { describe, expect, it, vi } from 'vitest';

import { cutSelectedArea } from './cutSelectedArea';
import { selectRect } from './selectRect';

describe('cutSelectedArea', () => {
  const getImageData = vi.fn<CanvasRenderingContext2D['getImageData']>();
  const canvas = {
    getContext: () => ({ getImageData }),
    height: 100,
    width: 200,
  } as unknown as HTMLCanvasElement;

  it.each([
    ['inside the image', [20, 30, 40, 50], [20, 30, 40, 50]],
    ['larger than the image', [-10, -20, 300, 400], [0, 0, 200, 100]],
    ['over a corner', [180, 90, 40, 40], [180, 90, 20, 10]],
  ])('cuts a selection %s', (_, [x, y, width, height], expected) => {
    getImageData.mockClear();
    selectRect({ height, width, x, y });
    cutSelectedArea(canvas);

    expect(getImageData).toHaveBeenCalledExactlyOnceWith(...expected);
  });

  it('cuts nothing when the selection is out of the image', () => {
    getImageData.mockClear();
    selectRect({ height: 10, width: 10, x: 200, y: 0 });

    expect(cutSelectedArea(canvas)).toBeUndefined();
    expect(getImageData).not.toHaveBeenCalled();
  });
});
