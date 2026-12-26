import { Deferred } from '@josselinbuils/utils/Deferred';
import { Subject } from '@josselinbuils/utils/Subject';

import { type Dataset } from '@/apps/DICOMViewer/models/Dataset';
import { hasDensities } from '@/apps/DICOMViewer/utils/hasDensities';
import { V } from '@/apps/DICOMViewer/utils/math/Vector';

// Without inline types, which would keep the import and load the worker in the page
import type { VolumeAnalysis } from '../worker/helpers/analyzeVolume';
import type { PrepareRequest, PrepareResponse } from '../worker/prepareWorker';

import { REFERENCE_SIZE_MM } from '../constants';
import { VolumeShaders } from './VolumeShaders';

const FRAMES_PER_TASK = 16;
const MAX_MIPMAP_LEVEL = 4;

export type PreparedVolume = {
  /** View whose image is being drawn, the others wait for their turn. */
  activeRenderer?: object;
  bricks: GPUTexture;
  depth: GPUTexture;
  /** In voxels. */
  dimensions: number[];
  labels: GPUTexture;
  /** Depends on the view, `opacityKey` tells which one it was drawn for. */
  opacity: GPUTexture;
  opacityKey?: string;
  /** From mm to the units of the shaders. */
  scale: number;
  shaders: VolumeShaders;
  /** Between the voxels, in units of the shaders. */
  spacing: number[];
  vessels?: VolumeAnalysis['vessels'];
  volume: GPUTexture;
};

/** Finds the tissues of a volume in a worker, then sends them to the GPU. */
export class VolumePreparation {
  readonly onProgress = new Subject<number>();
  progress = 0;

  private deferred = new Deferred<PreparedVolume>();
  private slicesPerFrame: number;
  private volume: PreparedVolume;
  private worker = new Worker(
    new URL('../worker/prepareWorker.ts', import.meta.url),
    { type: 'module' },
  );

  constructor(
    private device: GPUDevice,
    private dataset: Dataset,
  ) {
    const { dimensionsMm, dimensionsVoxels, voxelSpacing } = dataset.volume!;
    const [, medianSize] = dimensionsMm.toSorted((a, b) => a - b);
    const mipLevelCount = MAX_MIPMAP_LEVEL + 1;
    const scale = REFERENCE_SIZE_MM / medianSize;
    const [width, height, frameCount] = dimensionsVoxels;
    const [spacingX, spacingY, spacingZ] = V(voxelSpacing).scale(scale);

    // The slices of an MR scan are often much thicker than its pixels
    this.slicesPerFrame = hasDensities(dataset)
      ? 1
      : Math.max(Math.floor(spacingZ / spacingX), 1);

    const depth = (frameCount - 1) * this.slicesPerFrame + 1;
    const dimensions = [width, height, depth];
    const halfSize = dimensions.map((length) => length >> 1);

    this.volume = {
      bricks: this.createTexture(
        'rgba16float',
        dimensions.map((length) => Math.ceil(length / 8)),
      ),
      depth: this.createTexture('r8unorm', [
        width >> 2,
        height >> 2,
        halfSize[2],
      ]),
      dimensions,
      labels: this.createTexture('rg8unorm', halfSize),
      opacity: this.createTexture('r8unorm', halfSize, mipLevelCount),
      scale,
      shaders: new VolumeShaders(device),
      spacing: [spacingX, spacingY, spacingZ / this.slicesPerFrame],
      volume: this.createTexture('r16float', dimensions, mipLevelCount),
    };
    this.worker.addEventListener('message', this.handleResponse);
    this.worker.addEventListener('error', () => {
      this.fail(new Error('The worker that prepares the volume has failed.'));
    });
    void this.sendFrames();
  }

  destroy(): void {
    this.fail(new Error('The volume is not needed anymore.'));
  }

  async getVolume(): Promise<PreparedVolume> {
    return this.deferred.promise;
  }

  private createTexture(
    format: GPUTextureFormat,
    size: number[],
    mipLevelCount = 1,
  ): GPUTexture {
    return this.device.createTexture({
      dimension: '3d',
      format,
      mipLevelCount,
      size,
      usage:
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING,
    });
  }

  private fail(error: Error): void {
    this.worker.terminate();
    this.deferred.reject(error);
  }

  private async finish({
    depth,
    labels,
    vessels,
  }: VolumeAnalysis): Promise<void> {
    const { shaders, ...textures } = this.volume;

    this.worker.terminate();
    await Promise.all([
      shaders.loadPipelines('r16float', ['downsample']),
      shaders.loadPipelines('rgba16float', ['bricks']),
    ]);

    const encoder = this.device.createCommandEncoder();

    this.write(textures.depth, depth);
    this.write(textures.labels, labels);
    shaders.generateMipmaps(encoder, textures.volume);
    shaders.drawSlices(encoder, 'bricks', textures.bricks, {
      labels: textures.labels.createView(),
      volume: textures.volume.createView(),
    });
    this.device.queue.submit([encoder.finish()]);
    this.volume.vessels = vessels;
    this.dataset.setHasContrast(vessels !== undefined);
    this.deferred.resolve(this.volume);
  }

  private handleResponse = ({ data }: MessageEvent<PrepareResponse>): void => {
    if (this.isDatasetClosed()) {
      this.destroy();
    } else if ('progress' in data) {
      this.progress = data.progress;
      this.onProgress.next(data.progress);
    } else if ('slices' in data) {
      this.write(this.volume.volume, data.slices, data.firstSlice);
    } else {
      this.finish(data).catch((error: unknown) => this.deferred.reject(error));
    }
  };

  private isDatasetClosed(): boolean {
    return this.dataset.frames[0].pixelData === undefined;
  }

  private send(request: PrepareRequest, transfer: Transferable[] = []): void {
    this.worker.postMessage(request, transfer);
  }

  /** Copies the frames, that the other views need too, without freezing the page. */
  private async sendFrames(): Promise<void> {
    const { frames, volume } = this.dataset;
    const { dimensionsVoxels, voxelSpacing } = volume!;

    this.send({
      dimensions: dimensionsVoxels,
      hasDensities: hasDensities(this.dataset),
      slicesPerFrame: this.slicesPerFrame,
      voxelSpacing: V(voxelSpacing).scale(this.volume.scale),
    });

    for (const [index, frame] of frames.entries()) {
      if (this.isDatasetClosed()) {
        this.destroy();
        return;
      }

      const { pixelData, rescaleIntercept, rescaleSlope } = frame;
      const copy = new Int16Array(pixelData!);
      this.send({ pixelData: copy, rescaleIntercept, rescaleSlope }, [
        copy.buffer,
      ]);

      if (index % FRAMES_PER_TASK === 0) {
        await new Promise((resolve) => {
          window.setTimeout(resolve);
        });
      }
    }
  }

  private write(
    texture: GPUTexture,
    data: Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
    firstSlice = 0,
  ): void {
    const { height, width } = texture;
    const bytesPerRow = width * (texture.format === 'r8unorm' ? 1 : 2);

    this.device.queue.writeTexture(
      { origin: [0, 0, firstSlice], texture },
      data,
      { bytesPerRow, rowsPerImage: height },
      [width, height, data.byteLength / bytesPerRow / height],
    );
  }
}
