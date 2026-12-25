import { describe, expect, it } from 'vitest';

import { getDepthSize } from './depth';

describe('getDepthSize', () => {
  it('keeps the proportions of the image, in whole patches', () => {
    expect(getDepthSize(4032, 3024)).toEqual({ height: 392, width: 518 });
    expect(getDepthSize(3024, 4032)).toEqual({ height: 518, width: 392 });
  });

  it('keeps a patch of a very long image', () => {
    expect(getDepthSize(10_000, 10)).toEqual({ height: 14, width: 518 });
  });
});
