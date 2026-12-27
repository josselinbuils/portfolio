import { describe, expect, it } from 'vitest';

import { moveSections } from './pageLabels';

describe('moveSections', () => {
  const createSection = (
    style: number,
    firstNumber: number,
    firstPage: number,
  ) => ({
    firstNumber,
    firstPage,
    prefix: '',
    style,
  });
  const ROMAN = 3;
  const DECIMAL = 1;
  /** i, ii, 1, 2, 3 */
  const sections = [createSection(ROMAN, 1, 0), createSection(DECIMAL, 1, 2)];

  it.each([
    ['the same pages', [0, 1, 2, 3, 4], sections],
    [
      'a page moved from one section to another one',
      [2, 0, 3, 4, 1],
      [
        createSection(DECIMAL, 1, 0),
        createSection(ROMAN, 1, 1),
        createSection(DECIMAL, 2, 2),
        createSection(ROMAN, 2, 4),
      ],
    ],
    [
      'removed and added pages',
      [1, 9, 3],
      [createSection(ROMAN, 1, 0), createSection(DECIMAL, 1, 2)],
    ],
  ])('numbers %s', (_, pageIds, expected) => {
    expect(moveSections(sections, pageIds, (id) => id > 4)).toEqual(expected);
  });
});
