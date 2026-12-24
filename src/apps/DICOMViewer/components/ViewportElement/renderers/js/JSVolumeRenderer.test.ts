import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ViewType } from '@/apps/DICOMViewer/interfaces/ViewType';
import { Dataset } from '@/apps/DICOMViewer/models/Dataset';
import { DicomFrame } from '@/apps/DICOMViewer/models/DicomFrame';
import { Viewport } from '@/apps/DICOMViewer/models/Viewport';

import { JSVolumeRenderer } from './JSVolumeRenderer';

describe('JSVolumeRenderer', () => {
  const SIZE = 32;
  let images: { pixels: Uint32Array; width: number }[];

  function createCanvas(): HTMLCanvasElement {
    const canvas = {};
    const context = {
      canvas,
      clearRect: vi.fn<() => void>(),
      drawImage: vi.fn<() => void>(),
      fillRect: vi.fn<() => void>(),
      putImageData: vi.fn<() => void>(),
    };
    return Object.assign(canvas, {
      getContext: () => context,
    }) as unknown as HTMLCanvasElement;
  }

  // Cube of 32 voxels of 1 mm, seen at a zoom that gives a pixel per voxel
  async function render(
    getVoxel: (x: number, y: number, z: number) => number,
    viewType: ViewType,
  ): Promise<number[][]> {
    const dicomFrames = Array.from({ length: SIZE }, (_, z) => {
      const voxels = Int16Array.from({ length: SIZE * SIZE }, (__, i) =>
        getVoxel(i % SIZE, Math.floor(i / SIZE), z),
      );
      return new DicomFrame({
        bitsAllocated: 16,
        columns: SIZE,
        imageOrientation: [
          [1, 0, 0],
          [0, 1, 0],
        ],
        imagePosition: [0, 0, z],
        photometricInterpretation: 'MONOCHROME2',
        pixelData: new Uint8Array(voxels.buffer),
        pixelRepresentation: 1,
        pixelSpacing: [1, 1],
        rows: SIZE,
        sopInstanceUID: `${z}`,
        windowCenter: 128,
        windowWidth: 256,
      });
    });
    const viewport = Viewport.create(
      Dataset.create('cube', dicomFrames),
      viewType,
      'JavaScript',
    );
    viewport.width = SIZE;
    viewport.height = SIZE;
    viewport.camera.fieldOfView = SIZE;

    await new JSVolumeRenderer(createCanvas()).render(viewport);

    const { pixels, width } = images.at(-1)!;
    return Array.from({ length: pixels.length / width }, (_, row) =>
      Array.from(pixels.subarray(row * width, (row + 1) * width)),
    );
  }

  beforeEach(() => {
    images = [];
    vi.stubGlobal('document', { createElement: createCanvas });
    vi.stubGlobal(
      'ImageData',
      function ImageData(data: Uint8ClampedArray, width: number) {
        images.push({ pixels: new Uint32Array(data.buffer), width });
      },
    );
  });

  it('renders the voxels of a slice', async () => {
    const pixels = await render((x, y) => x + y * 4, 'axial');
    const getGrey = (value: number) => (0xff000000 | (value * 0x10101)) >>> 0;

    expect(pixels[0][0]).toBe(getGrey(0));
    expect(pixels[3][20]).toBe(getGrey(32));
    expect(pixels[30][30]).toBe(getGrey(150));
  });

  it('renders the first dense voxel met by a ray, and nothing without any', async () => {
    const pixels = await render((x, y) => {
      if (x < 16) {
        return 0;
      }
      return y < 8 ? 0 : 255 - y;
    }, 'bones');

    expect(pixels[10][4]).toBe(0);
    expect(pixels[10][20] & 0xff).toBe(247);
  });
});
