import { deflateSync } from 'node:zlib';
import { describe, expect, it, type Mock, vi } from 'vitest';

import {
  type CompressedFile,
  type CompressionSettings,
} from '../../../types/Document';
import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';
import { inflateStreams } from '../../testing/inflateStreams';
import { Compression } from './Compression';
import { getCompression } from './getCompression';
import { type EncodeJpeg } from './shrinkPicture';

describe('Compression', () => {
  const SETTINGS: CompressionSettings = {
    areAttachmentsRemoved: false,
    dpi: 72,
    isMetadataRemoved: false,
    quality: 0.5,
  };
  /** 16 pixels by 8. */
  const JPEG = Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAIABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABkRAAIDAQAAAAAAAAAAAAAAAAAFQoHBQ//aAAwDAQACEQMRAD8AjpgEEnStFG8Lw//Z',
    'base64',
  );
  const GREY = '/ColorSpace /DeviceGray /BitsPerComponent 8';

  /** All of one color, but for a noise that cannot be compressed. */
  function createPicture(
    size: number,
    properties: string,
    color: number[],
  ): string {
    let seed = 1;

    return createStream(
      `/Type /XObject /Subtype /Image /Width ${size} /Height ${size} ${properties}`,
      Array.from({ length: size ** 2 * color.length }, (_, index) => {
        seed = (seed * 16_807) % 2_147_483_647;
        return String.fromCharCode(color[index % color.length] ^ (seed & 1));
      }).join(''),
    );
  }

  /** One page of 200 points, with these resources. The next objects start at 5. */
  function createFile(
    content: string,
    resources: string,
    objects: string[],
    catalog = '',
  ): Uint8Array {
    return createTestFile([
      `<< /Type /Catalog /Pages 2 0 R ${catalog} >>`,
      '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R
        /Resources << ${resources} >> >>`,
      createStream('', content),
      ...objects,
    ]);
  }

  async function compress(
    file: Uint8Array,
    settings: Partial<CompressionSettings> = {},
    {
      encodeJpeg = vi.fn<EncodeJpeg>(() =>
        Promise.resolve(new TextEncoder().encode('new picture')),
      ),
      password,
    }: { encodeJpeg?: EncodeJpeg; password?: string } = {},
  ): Promise<{
    encodeJpeg: Mock<EncodeJpeg>;
    engine: Awaited<ReturnType<typeof createTestEngine>>['engine'];
    result: CompressedFile;
  }> {
    const { engine, methods } = await createTestEngine();
    methods.openFile(file, password);
    const compression = new Compression(engine, encodeJpeg);
    let result: CompressedFile | undefined;

    while (!result) {
      ({ result } = await compression.run({ ...SETTINGS, ...settings }));
    }
    return { encodeJpeg: vi.mocked(encodeJpeg), engine, result };
  }

  it('gives the pictures the resolution of the largest place where they are shown', async () => {
    const { encodeJpeg, engine, result } = await compress(
      createFile(
        'q 50 0 0 50 0 0 cm /P Do Q q 0 80 -80 0 180 100 cm /P Do Q',
        '/XObject << /P 5 0 R >>',
        [createPicture(200, GREY, [64])],
      ),
      { dpi: 36 },
    );
    const [[picture, quality]] = encodeJpeg.mock.calls;

    expect(picture).toMatchObject({ height: 40, width: 40 });
    expect([...picture.pixels.subarray(0, 4)]).toEqual([64, 64, 64, 255]);
    expect(quality).toBe(0.5);
    expect(result.place).toMatchObject({ pageId: 0 });
    expect(await inflateStreams(result.file)).toMatch(
      /\/Width 40\b[^]*new picture/,
    );
    // The fake JPEG cannot be read
    expect(result.differentPages).toEqual([0]);
    expect(engine.document.state.isChanged).toBe(false);
  });

  it('never makes a picture larger, nor changes one whose place is not known', async () => {
    const { encodeJpeg } = await compress(
      createFile(
        '200 0 0 200 0 0 cm /P Do /Pattern cs /T scn 0 0 1 1 re f',
        '/XObject << /P 5 0 R >> /Pattern << /T 6 0 R >>',
        [
          createPicture(180, GREY, [64]),
          createStream(
            `/PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 1 1] /XStep 1
              /YStep 1 /Resources << /XObject << /P 7 0 R >> >>`,
            '/P Do',
          ),
          createPicture(300, GREY, [64]),
        ],
      ),
    );

    expect(encodeJpeg.mock.calls.map(([{ width }]) => width)).toEqual([
      180, 300,
    ]);
  });

  it.each([
    [
      'CMYK',
      '/ColorSpace /DeviceCMYK /BitsPerComponent 8',
      [0, 0, 0, 126],
      [147, 149, 152],
    ],
    [
      'an inverted Decode array',
      '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Decode [1 0 1 0 1 0]',
      [0, 126, 126],
      [255, 128, 128],
    ],
    [
      'a palette',
      '/ColorSpace [/Indexed /DeviceRGB 1 <204060214161>] /BitsPerComponent 8',
      [0],
      [32, 64, 96],
    ],
  ])('reads the colors of %s', async (_, properties, data, color) => {
    const { encodeJpeg } = await compress(
      createFile('200 0 0 200 0 0 cm /P Do', '/XObject << /P 5 0 R >>', [
        createPicture(200, properties, data),
      ]),
    );
    const [[{ pixels }]] = encodeJpeg.mock.calls;

    color.forEach((value, index) =>
      expect(Math.abs(pixels[index] - value)).toBeLessThan(12),
    );
  });

  it.each([
    ['in black and white', '/ColorSpace /DeviceGray /BitsPerComponent 1'],
    ['that is a mask', '/ImageMask true /BitsPerComponent 1'],
    ['with a transparent color', `${GREY} /Mask [0 10]`],
    ['whose colors are not known', '/ColorSpace /Cs1 /BitsPerComponent 8'],
    ['that is damaged', `${GREY} /Filter /DCTDecode`],
  ])('leaves alone a picture %s', async (_, properties) => {
    const picture = createPicture(200, properties, [64]);
    const { encodeJpeg, result } = await compress(
      createFile('10 0 0 10 0 0 cm /P Do', '/XObject << /P 5 0 R >>', [
        picture,
      ]),
    );

    expect(encodeJpeg).not.toHaveBeenCalled();
    expect(result.differentPages).toEqual([]);
    expect(await inflateStreams(result.file)).toContain(
      /stream\n([^]*)\nendstream/.exec(picture)?.[1],
    );
  });

  it('makes the transparency smaller', async () => {
    const file = createFile(
      '1 0 0 rg 0 0 200 200 re f 100 0 0 100 0 0 cm /P Do',
      '/XObject << /P 5 0 R >>',
      [
        createPicture(10, `${GREY} /SMask 6 0 R`, [16]),
        createPicture(400, GREY, [64]),
      ],
    );
    const { result } = await compress(file);

    expect(result.differentPages).toEqual([]);
    expect(await inflateStreams(result.file)).toMatch(/\/Width 100\b/);
    expect(result.file.size).toBeLessThan(20_000);
  });

  it('keeps the password of a protected file, and what it protects', async () => {
    const { engine, methods } = await createTestEngine();
    methods.openFile(await readTestFile('encrypted.pdf'), 'view');
    const { permissions } = engine.document.info;
    methods.unlockPermissions('master');
    await methods.insertPicture(0, new Blob([JPEG, new Uint8Array(9000)]), {
      angle: 0,
      height: 80,
      width: 160,
      x: 50,
      y: 50,
    });
    const { file } = await methods.saveFile();
    const { engine: compressedEngine, result } = await compress(
      await file.bytes(),
      { isMetadataRemoved: true },
      { encodeJpeg: () => Promise.resolve(JPEG), password: 'view' },
    );
    const bytes = await result.file.bytes();

    expect(compressedEngine.document.state.isChanged).toBe(false);
    expect(result.differentPages).toEqual([]);
    expect(result.file.size).toBeLessThan(file.size - 8000);
    expect(methods.openFile(bytes)).toEqual({ type: 'locked' });
    methods.openFile(bytes, 'view');
    expect(engine.document.info.permissions).toEqual(permissions);
  });

  it('removes what is not seen, when asked', async () => {
    const file = createFile(
      '',
      '',
      [
        createStream('/Type /Metadata /Subtype /XML', '<secret-metadata/>'),
        createStream('/Type /EmbeddedFile', 'secret attachment'),
        '<< /Type /Filespec /F (a.txt) /EF << /F 6 0 R >> >>',
      ],
      '/Metadata 5 0 R /Names << /EmbeddedFiles << /Names [(a) 7 0 R] >> >>',
    );
    const { engine, methods } = await createTestEngine();
    methods.openFile(file);
    const kept = await compress(file);
    const removed = await compress(file, {
      areAttachmentsRemoved: true,
      isMetadataRemoved: true,
    });

    expect(getCompression(engine).extras).toEqual({
      hasAttachments: true,
      hasMetadata: true,
      hasPictures: false,
    });
    expect(await inflateStreams(kept.result.file)).toMatch(
      /secret-metadata[^]*secret attachment|secret attachment[^]*secret-metadata/,
    );
    expect(await inflateStreams(removed.result.file)).not.toContain('secret');
  });

  it('writes only once what is the same', async () => {
    const data = 'the same letters '.repeat(200);
    const { result } = await compress(
      createFile('', '/XObject << /A 5 0 R /B 6 0 R >>', [
        createStream('/Type /XObject /Subtype /Form /BBox [0 0 9 9]', data),
        createStream('/Type /XObject /Subtype /Form /BBox [0 0 9 9]', data),
      ]),
    );
    const text = await inflateStreams(result.file);

    expect(text.split(data)).toHaveLength(2);
  });

  it('leaves alone a stream that is damaged', async () => {
    const letters = 'the first letters '.repeat(500);
    const data = deflateSync(letters, { level: 1 }).toString('hex');
    const damagedData = `${data.slice(0, -8)}00000000`;
    const { result } = await compress(
      createFile('', '/XObject << /A 5 0 R >>', [
        createStream(
          '/Type /XObject /Subtype /Form /BBox [0 0 9 9] /Filter [/ASCIIHexDecode /FlateDecode]',
          damagedData,
        ),
      ]),
    );

    expect(await result.file.text()).toContain(damagedData);
  });
});
