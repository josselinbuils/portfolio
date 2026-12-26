import { describe, expect, it } from 'vitest';

import { getAppPath } from '@/platform/utils/getAppPath';

import { MinitelDescriptor } from '../MinitelDescriptor';
import { getPathTarget } from './getPathTarget';

describe('getPathTarget', () => {
  it.each(['', 'aww', 'rust wasm', 'c# & 100%'])(
    'gives back what getAppPath was given: "%s"',
    (target) => {
      expect(getPathTarget(getAppPath(MinitelDescriptor, target))).toBe(target);
    },
  );

  it('accepts an address typed by hand', () => {
    expect(getPathTarget('/app/Minitel#100%')).toBe('100%');
  });
});
