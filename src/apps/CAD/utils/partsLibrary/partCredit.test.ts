import { describe, expect, it } from 'vitest';

import { type Feature, type PartCredit } from '../../types/Feature';
import { formatCredits, getCredits, parseCredit } from './partCredit';

describe('partCredit', () => {
  const CREDIT: PartCredit = {
    id: 'raspberry_pi_5',
    licence: 'CC BY 3.0',
    name: 'Raspberry Pi 5',
    source: 'FreeCAD library',
    sourceUrl:
      'https://raw.githubusercontent.com/FreeCAD/FreeCAD-library/1a2b/A.step',
  };

  const createImport = (id: string, part?: PartCredit): Feature => ({
    data: '',
    format: 'step',
    id,
    name: id,
    part,
    type: 'import',
  });

  it('reads what was saved, and nothing else', () => {
    expect(parseCredit({ ...CREDIT, other: 1 })).toStrictEqual(CREDIT);
  });

  it.each([
    undefined,
    null,
    'text',
    {},
    { ...CREDIT, id: 'a/../b' },
    { ...CREDIT, licence: '' },
    { ...CREDIT, name: 12 },
    { ...CREDIT, source: 'a'.repeat(1000) },
  ])('refuses %j', (value) => {
    expect(parseCredit(value)).toBeUndefined();
  });

  it.each(['javascript:alert(1)', 'https://example.com/A.step', 12])(
    'forgets the address %s',
    (sourceUrl) => {
      expect(parseCredit({ ...CREDIT, sourceUrl })).toStrictEqual({
        ...CREDIT,
        sourceUrl: undefined,
      });
    },
  );

  it('lists each part once, without the other files', () => {
    expect(
      getCredits([
        createImport('1', CREDIT),
        createImport('2'),
        createImport('3', CREDIT),
      ]),
    ).toEqual([CREDIT]);
  });

  it('writes a line for each part', () => {
    expect(
      formatCredits([
        CREDIT,
        { id: 'm3', licence: 'MIT', name: 'M3 nut', source: 'step.parts' },
      ]),
    ).toBe(
      [
        `Raspberry Pi 5, FreeCAD library, licence: CC BY 3.0, https://www.step.parts/parts/raspberry_pi_5, from ${CREDIT.sourceUrl}`,
        'M3 nut, step.parts, licence: MIT, https://www.step.parts/parts/m3',
      ].join('\n'),
    );
  });
});
