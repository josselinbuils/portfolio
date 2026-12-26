import { describe, expect, it } from 'vitest';

import { decodeFrames } from './decodeFrames';

describe('decodeFrames', () => {
  /** Two frames of one pixel. */
  function createFile(...elements: number[][]): ArrayBuffer {
    return new Uint8Array([
      ...new Uint8Array(128),
      ...toBytes('DICM'),
      ...write('00020010', 'UI', '1.2.840.10008.1.2.1'),
      ...write('00080018', 'UI', '1.2'),
      ...write('00280004', 'CS', 'MONOCHROME2'),
      ...write('00280008', 'IS', '2'),
      ...write('00280010', 'US', [1, 0]),
      ...write('00280011', 'US', [1, 0]),
      ...elements.flat(),
      ...write('00280100', 'US', [16, 0]),
      ...write('00280103', 'US', [0, 0]),
      ...write('52009229', 'SQ', [
        ...writeGroup(
          '00209116',
          write('00200037', 'DS', String.raw`0\1\0\0\0\-1`),
        ),
        ...writeGroup('00289110', write('00280030', 'DS', String.raw`0.5\0.4`)),
        ...writeGroup(
          '00289132',
          write('00281050', 'DS', '80'),
          write('00281051', 'DS', '140'),
        ),
      ]),
      ...write(
        '52009230',
        'SQ',
        ...[10, 12].map((x) =>
          writeGroup(
            '00209113',
            write('00200032', 'DS', String.raw`${x}\-3\7`),
          ),
        ),
      ),
      ...write('7FE00010', 'OW', [1, 0, 2, 0]),
    ]).buffer;
  }

  function toBytes(value: number | string): number[] {
    return typeof value === 'string'
      ? [...new TextEncoder().encode(value)]
      : [...new Uint8Array(new Uint32Array([value]).buffer)];
  }

  /** The values of a sequence are its items. */
  function write(
    tag: string,
    vr: string,
    ...values: (number[] | string)[]
  ): number[] {
    const id = [2, 0, 6, 4].map((i) => parseInt(tag.slice(i, i + 2), 16));
    const value = values.flatMap((part) => {
      const bytes =
        typeof part === 'string'
          ? toBytes(part.padEnd(part.length + (part.length % 2)))
          : part;
      return vr === 'SQ'
        ? [0xfe, 0xff, 0x00, 0xe0, ...toBytes(bytes.length), ...bytes]
        : bytes;
    });
    const length = toBytes(value.length);

    return [
      ...id,
      ...toBytes(vr),
      ...(['OW', 'SQ'].includes(vr) ? [0, 0, ...length] : length.slice(0, 2)),
      ...value,
    ];
  }

  function writeGroup(tag: string, ...elements: number[][]): number[] {
    return write(tag, 'SQ', elements.flat());
  }

  it('reads what the frames share and what each one has', () => {
    const frames = decodeFrames([{ content: createFile(), name: 'scan' }]);

    expect(frames).toHaveLength(2);
    expect(frames[1]).toMatchObject({
      imageOrientation: [
        [0, 1, 0],
        [0, 0, -1],
      ],
      imagePosition: [12, -3, 7],
      pixelSpacing: [0.5, 0.4],
      windowCenter: 80,
      windowWidth: 140,
    });
  });

  it('prefers the usual tags', () => {
    const content = createFile(write('00280030', 'DS', String.raw`2\2`));
    const [frame] = decodeFrames([{ content, name: 'scan' }]);

    expect(frame.pixelSpacing).toEqual([2, 2]);
    expect(frame.imagePosition).toEqual([10, -3, 7]);
  });
});
