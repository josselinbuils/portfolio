import { describe, expect, it } from 'vitest';

import { parsePage, parsePart } from './parseParts';

describe('parseParts', () => {
  const FILES =
    'https://media.githubusercontent.com/media/earthtojake/step.parts/';
  const RECORD = {
    attributes: {
      lengthMm: 12,
      nested: { value: 1 },
      nominalSize: 'M3 x 12 mm',
      thread: 'M3',
    },
    byteSize: 58_963,
    family: 'socket-head-cap-screw',
    glbUrl: 'https://files.step.parts/iso4762_m3x12.glb',
    id: 'iso4762_m3x12',
    name: 'ISO 4762 socket head cap screw, M3 x 12 mm',
    pngUrl: 'https://files.step.parts/iso4762_m3x12.png',
    sha256: 'a'.repeat(64),
    standard: { body: 'ISO', designation: 'ISO 4762', number: '4762' },
    stepUrl: `${FILES}1a2b/catalog/step/iso4762_m3x12.step`,
    tags: ['screw', 12, 'metric'],
  };

  it('keeps what the app needs', () => {
    expect(parsePart(RECORD)).toEqual({
      attributes: { lengthMm: 12, nominalSize: 'M3 x 12 mm', thread: 'M3' },
      family: 'socket-head-cap-screw',
      fileSize: 58_963,
      fileUrl: RECORD.stepUrl,
      id: 'iso4762_m3x12',
      licence: 'MIT, the default of step.parts',
      name: 'ISO 4762 socket head cap screw, M3 x 12 mm',
      pictureUrl: RECORD.pngUrl,
      sha256: RECORD.sha256,
      shapeUrl: RECORD.glbUrl,
      source: 'step.parts',
      standard: 'ISO 4762',
      tags: ['screw', 'metric'],
    });
  });

  it.each([
    ['another host', { stepUrl: 'https://example.com/part.step' }],
    [
      'a host that looks like the right one',
      { stepUrl: 'https://media.githubusercontent.com.example.com/part.step' },
    ],
    [
      'the files of someone else',
      { stepUrl: `${FILES}../../someone/else/part.step` },
    ],
    ['no encryption', { stepUrl: RECORD.stepUrl.replace('https', 'http') }],
    ['a script', { stepUrl: 'javascript:alert(1)' }],
    ['an id that is a path', { id: '../parts' }],
    ['no name', { name: undefined }],
    ['a name that is too long', { name: 'a'.repeat(1000) }],
    ['no size', { byteSize: '58963' }],
    ['no sum to check the file', { sha256: 'abc' }],
  ])('refuses a part with %s', (_, change) => {
    expect(parsePart({ ...RECORD, ...change })).toBeUndefined();
  });

  it.each([undefined, null, 'text', 12, []])(
    'refuses %j as a part',
    (value) => {
      expect(parsePart(value)).toBeUndefined();
    },
  );

  it('does without a picture of another host', () => {
    expect(
      parsePart({ ...RECORD, pngUrl: 'https://example.com/part.png' }),
    ).toMatchObject({ id: RECORD.id, pictureUrl: undefined });
  });

  it('gives the licence of the source', () => {
    const stepSource =
      'https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/1a2b/A.step';

    expect(parsePart({ ...RECORD, stepSource })).toMatchObject({
      licence: 'CC BY-SA 4.0 with the KiCad exception',
      source: 'KiCad',
      sourceUrl: stepSource,
    });
  });

  it('does not invent the licence of another source', () => {
    expect(
      parsePart({ ...RECORD, stepSource: 'https://example.com/part.step' }),
    ).toMatchObject({
      licence: 'Not stated',
      source: 'Its maker',
      sourceUrl: undefined,
    });
  });

  it('leaves out the parts of a page that cannot be used', () => {
    expect(
      parsePage({ hasNextPage: true, items: [RECORD, { id: 'broken' }] }),
    ).toMatchObject({ hasNextPage: true, parts: [{ id: RECORD.id }] });
  });

  it.each([undefined, {}, { items: 'none' }])(
    'refuses %j as a page',
    (value) => {
      expect(() => parsePage(value)).toThrow('cannot be read');
    },
  );
});
