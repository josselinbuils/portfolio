import { describe, expect, it } from 'vitest';

import {
  type CataloguePart,
  type PartValue,
} from '../../../types/CataloguePart';
import { getPartName } from '../../../utils/partsLibrary/partNames';
import {
  changeSize,
  getPartFacts,
  getSizeDetails,
  getSizeLists,
  getSizeOptions,
} from './partSizes';

describe('partSizes', () => {
  const createPart = (
    name: string,
    attributes: Record<string, PartValue>,
    standard?: string,
  ): CataloguePart => ({
    attributes,
    family: 'family',
    fileSize: 1000,
    fileUrl: '',
    id: name.toLowerCase().replaceAll(/\W+/g, '_'),
    licence: 'MIT',
    name,
    sha256: '',
    source: 'step.parts',
    standard,
    tags: [],
  });

  const createScrew = (thread: string, lengthMm: number) =>
    createPart(
      `ISO 4762 socket head cap screw, ${thread} x ${lengthMm} mm`,
      { lengthMm, nominalSize: `${thread} x ${lengthMm} mm`, thread },
      'ISO 4762',
    );

  const SCREWS = [
    createScrew('M10', 100),
    createScrew('M3', 12),
    createScrew('M3', 6),
    createScrew('M10', 20),
    createScrew('M3', 20),
  ];
  const BEARINGS = [
    createPart('608 ball bearing', { boreMm: 8, code: '608', widthMm: 7 }),
    createPart('623 ball bearing', { boreMm: 3, code: '623', widthMm: 4 }),
    createPart('688 ball bearing', { boreMm: 8, code: '688', widthMm: 4 }),
  ];

  const getOptions = (parts: CataloguePart[], part = parts[0]) => {
    const lists = getSizeLists(parts);

    return Object.fromEntries(
      lists.map((list) => [
        list.label,
        getSizeOptions(parts, lists, part, list).map(([, text]) => text),
      ]),
    );
  };

  it('lists the lengths that exist for the thread, in order', () => {
    expect(getOptions(SCREWS, SCREWS[1])).toEqual({
      Length: ['6 mm', '12 mm', '20 mm'],
      Thread: ['M3', 'M10'],
    });
    expect(getOptions(SCREWS)).toMatchObject({ Length: ['20 mm', '100 mm'] });
  });

  it('is happy with one list when it is enough', () => {
    expect(getOptions(BEARINGS)).toEqual({ Code: ['608', '623', '688'] });
    expect(getSizeDetails(BEARINGS, getSizeLists(BEARINGS), BEARINGS[0])).toBe(
      'Bore 8 mm, Width 7 mm',
    );
  });

  it('lists what differs in the names when there is nothing else', () => {
    expect(
      getOptions([
        createPart('Pin Header 1x02 Vertical', {}),
        createPart('Pin Header 1x03 Vertical', {}),
      ]),
    ).toEqual({ Model: ['1x02', '1x03'] });
  });

  it('leaves out what the models have in common', () => {
    expect(
      getOptions([
        createPart('R Array 2x0603', { model: 'R_Array_2x0603' }),
        createPart('R Array 4x0402', { model: 'R_Array_4x0402' }),
      ]),
    ).toEqual({ Model: ['2x0603', '4x0402'] });
  });

  it('tells what the lists do not set', () => {
    const attributes = {
      geometryRepresentation: 'analytic simplified',
      gpioHeader: '40-pin',
      headStyle: 'socket-head',
      lengthMm: 12,
      model: 'Some screw',
      mountingStyle: 'smd',
      nominalSize: 'M3 x 12',
      thread: 'M3',
      wireless: true,
    };
    expect(
      getPartFacts(createPart('Some screw', attributes), getSizeLists(SCREWS)),
    ).toEqual([
      ['GPIO header', '40-pin'],
      ['Head style', 'Socket head'],
      ['Mounting style', 'SMD'],
      ['Wireless', 'Yes'],
    ]);
  });

  it('has no list for a single part', () => {
    expect(getOptions([SCREWS[0]])).toEqual({});
  });

  it('takes the closest length when the one of before does not exist', () => {
    const lists = getSizeLists(SCREWS);
    const change = (part: CataloguePart, key: string, value: string) =>
      getPartName(changeSize(SCREWS, lists, part, key, value));

    expect(change(SCREWS[1], 'lengthMm', '6')).toBe('ISO 4762 M3 × 6');
    expect(change(SCREWS[4], 'thread', 'M10')).toBe('ISO 4762 M10 × 20');
    expect(change(SCREWS[0], 'thread', 'M3')).toBe('ISO 4762 M3 × 20');
  });
});
