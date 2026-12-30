import { describe, expect, it } from 'vitest';

import { type CataloguePart } from '../../types/CataloguePart';
import { groupParts } from './groupParts';
import { getPartName } from './partNames';

describe('groupParts', () => {
  const createPart = (
    name: string,
    change?: Partial<CataloguePart>,
  ): CataloguePart => ({
    attributes: {},
    family: 'family',
    fileSize: 1000,
    fileUrl: '',
    id: name.toLowerCase().replaceAll(/\W+/g, '_'),
    licence: 'MIT',
    name,
    sha256: '',
    source: 'step.parts',
    tags: [],
    ...change,
  });

  const SCREWS = ['M3 x 12', 'M30 x 60', 'M3 x 6', 'M3 x 20'].map((size) =>
    createPart(`ISO 4762 socket head cap screw, ${size} mm`, {
      attributes: { nominalSize: `${size} mm` },
      standard: 'ISO 4762',
    }),
  );

  it('makes one product of the sizes of a screw', () => {
    expect(groupParts(SCREWS, '')).toMatchObject([
      { name: 'Socket head cap screw', note: 'ISO 4762 · 4 sizes' },
    ]);
  });

  it('puts what has the exact words first', () => {
    const products = groupParts([createPart('M30 nut'), ...SCREWS], 'M3');

    expect(products.map(({ name }) => name)).toEqual([
      'Socket head cap screw',
      'M30 nut',
    ]);
    expect(products[0].parts.map(getPartName)).toEqual([
      'ISO 4762 M3 × 12',
      'ISO 4762 M3 × 6',
      'ISO 4762 M3 × 20',
    ]);
  });

  it('chooses the size that was searched', () => {
    expect(groupParts(SCREWS, 'm3 x 20')[0].parts.map(getPartName)).toEqual([
      'ISO 4762 M3 × 20',
    ]);
  });

  it.each([
    ['BK pillow block', ['BK8 pillow block', 'BK10 pillow block']],
    [
      '20 x 20 profile, slot 6',
      ['20 x 20 profile, slot 6, 50 mm', '20 x 20 profile, slot 6, 100 mm'],
    ],
    ['TO-126 Vertical', ['TO-126 Vertical', 'TO-220 Vertical']],
    ['Raspberry Pi 5', ['Raspberry Pi 5']],
  ])('calls a product %s', (name, names) => {
    expect(
      groupParts(
        names.map((text) => createPart(text)),
        '',
      )[0].name,
    ).toBe(name);
  });
});
