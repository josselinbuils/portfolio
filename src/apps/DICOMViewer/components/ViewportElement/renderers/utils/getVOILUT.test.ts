import { describe, expect, it } from 'vitest';

import { getVOILUT } from './getVOILUT';

describe('getVOILUT', () => {
  it.each([2, 10, 256, 4096])(
    'goes from black to white in %i values',
    (width) => {
      const { table } = getVOILUT({ windowWidth: width });

      expect(table).toHaveLength(width);
      expect(table[0]).toEqual([0, 0, 0]);
      expect(table[width - 1]).toEqual([255, 255, 255]);
    },
  );
});
