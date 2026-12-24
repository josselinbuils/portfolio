import { describe, expect, it } from 'vitest';

import { Camera } from '../../../models/Camera';
import { getOrientationLetters } from './getOrientationLetters';

describe('getOrientationLetters', () => {
  function getLetters(direction: number[], upVector: number[]) {
    return getOrientationLetters(
      new Camera({
        baseFieldOfView: 100,
        eyePoint: [0, 0, 0],
        fieldOfView: 100,
        lookPoint: direction,
        upVector,
      }),
    );
  }

  it('follows the radiological convention', () => {
    expect(getLetters([0, 0, 1], [0, -1, 0])).toEqual({
      left: 'R',
      right: 'L',
      top: 'A',
    });
    expect(getLetters([0, 1, 0], [0, 0, 1])).toEqual({
      left: 'R',
      right: 'L',
      top: 'H',
    });
    expect(getLetters([-1, 0, 0], [0, 0, 1])).toEqual({
      left: 'A',
      right: 'P',
      top: 'H',
    });
  });

  it('uses the closest axis of a tilted acquisition', () => {
    expect(getLetters([0, 0.2, 1], [0, -1, 0.2]).top).toBe('A');
  });
});
