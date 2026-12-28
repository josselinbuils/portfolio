import { type Dataset } from '@/apps/DICOM/models/Dataset';
import { type Viewport } from '@/apps/DICOM/models/Viewport';
import { hasDensities } from '@/apps/DICOM/utils/hasDensities';
import { V } from '@/apps/DICOM/utils/math/Vector';

import { type Renderer } from '../../Renderer';
import {
  acquireSharedResources,
  releaseSharedResources,
} from '../utils/sharedResources';
import { MODES, VOLUME_VIEWS, type VolumeView } from './constants';
import {
  type PreparedVolume,
  VolumePreparation,
} from './helpers/VolumePreparation';
import { type VolumeBindings } from './helpers/VolumeShaders';

/** Beyond, a slow GPU would freeze the page, or be reset by the system. */
const BAND_BUDGET_MS = 24;
/** Leaves the browser the time to show the image, at 60 images per second. */
const FRAME_BUDGET_MS = 10.5;
/** To the right of the camera, above it and behind it. */
const LIGHT_POSITION = [-0.75, 0.75, 0.6];
/** In pixels per CSS pixel. */
const MIN_SCALE = 0.35;
/** Part of the image that is drawn first, to measure the speed of the GPU. */
const TEST_BAND_COUNT = 8;

type Drawing = {
  /** The image is drawn at once, or split into horizontal bands. */
  band: number;
  bandCount: number;
  isShown: boolean;
  sampleCount: number;
  view: VolumeView;
};

/**
 * Draws the 3D views. Each frame averages all the samples that the GPU can draw in
 * time, and the next frames add theirs as long as nothing changes.
 */
export class WebGPUVolumeRenderer implements Renderer {
  isConverging = false;

  private band = 0;
  private context?: GPUCanvasContext;
  private dataset?: Dataset;
  private device?: GPUDevice;
  /** Of the bands of the current sample. */
  private drawingTime = 0;
  private hasChanged = true;
  /** The mean of the samples, and the previous one that it is computed from. */
  private images: GPUTexture[] = [];
  private sample = 0;
  /** At full size, unknown until the GPU has been tested. */
  private sampleTime?: number;
  /** Size of the image, only reduced to follow the movements on a slow GPU. */
  private scale = 1;
  private uniforms?: GPUBuffer;
  private unsubscribeToViewport?: () => void;
  private volume?: PreparedVolume;

  constructor(private canvas: HTMLCanvasElement) {}

  destroy(): void {
    this.unsubscribeToViewport?.();
    this.images.forEach((image) => image.destroy());
    this.uniforms?.destroy();

    if (this.dataset !== undefined) {
      releaseSharedResources(this.dataset);
    }
    this.finish();
    delete this.device;
  }

  async init(
    viewport: Viewport,
    onProgress: (progress: number) => void,
  ): Promise<void> {
    this.dataset = viewport.dataset;

    const resources = await acquireSharedResources(this.dataset);
    const { device } = resources;
    resources.preparation ??= new VolumePreparation(device, this.dataset);

    const unsubscribe = resources.preparation.onProgress.subscribe(onProgress);

    try {
      this.volume = await resources.preparation.getVolume();
    } finally {
      unsubscribe();
    }

    const { shaders } = this.volume;
    const { entryPoint } = VOLUME_VIEWS[viewport.viewType]!;

    await Promise.all([
      shaders.loadPipelines('bgra8unorm', ['present']),
      shaders.loadPipelines('r8unorm', ['downsample', 'opacity']),
      shaders.loadPipelines('rgba16float', [entryPoint]),
    ]);

    this.uniforms = shaders.createUniforms();
    this.unsubscribeToViewport = viewport.onUpdate.subscribe(() => {
      this.hasChanged = true;
    });
    this.device = device;
  }

  async render(viewport: Viewport): Promise<void> {
    const view = VOLUME_VIEWS[viewport.viewType];

    if (this.device === undefined || view === undefined) {
      return;
    }
    const endTime = performance.now() + FRAME_BUDGET_MS;
    const volume = this.volume!;

    this.isConverging = true;

    // What the user moves does not wait
    if (this.hasChanged && this.sampleTime !== undefined) {
      volume.activeRenderer = this;
    }
    volume.activeRenderer ??= this;

    if (volume.activeRenderer !== this) {
      return;
    }

    if (this.hasChanged || this.scale < 1) {
      this.scale = this.hasChanged ? this.getMovingScale(viewport) : 1;
      this.hasChanged = false;
      this.band = 0;
      this.drawingTime = 0;
      this.sample = 0;
      this.resizeImages();
    }

    do {
      await this.renderSamples(viewport, view, endTime);
    } while (this.canRenderMore(endTime));
  }

  private canRenderMore(endTime: number): boolean {
    return (
      this.isConverging &&
      !this.hasChanged &&
      performance.now() + this.sampleTime! < endTime
    );
  }

  /** The camera, in the space of the shaders. */
  private computeUniforms(
    viewport: Viewport,
    view: VolumeView,
  ): Float32Array<ArrayBuffer> {
    const { camera, dataset, depth } = viewport;
    const { height, width } = this.images[0];
    const { firstVoxelCenter, orientation } = dataset.volume!;
    const { dimensions, scale: volumeScale, spacing, vessels } = this.volume!;
    const rotate = (vector: number[]) =>
      orientation.map((axis) => V(axis).dot(vector));

    const [right, down, front] = camera.getWorldBasis().map(rotate);
    const origin = V(viewport.getWorldOrigin()).sub(firstVoxelCenter);
    const lightDirection = [right, V(down).neg(), V(front).neg()]
      .map((axis, i) => V(axis).scale(LIGHT_POSITION[i]))
      .reduce((sum, axis) => V(sum).add(axis));

    // Heights of the corners of the volume
    const up = rotate([0, 0, 1]);
    const sides = up.map((c, i) => c * (dimensions[i] - 1) * spacing[i]);
    const [top, bottom] = [Math.max, Math.min].map((getLimit) =>
      sides.reduce((sum, side) => sum + getLimit(side, 0), 0),
    );

    return new Float32Array([
      ...V(rotate(origin)).scale(volumeScale),
      ((viewport.getPixelSize() * viewport.height) / height) * volumeScale,
      ...right,
      depth,
      ...down,
      view.mode,
      ...front,
      1 / volumeScale,
      ...dimensions,
      this.scale,
      ...spacing,
      view.exposure ?? 0,
      ...up,
      top,
      ...V(lightDirection).normalize(),
      bottom,
      width,
      height,
      vessels?.minHU ?? 0,
      vessels?.level ?? 0,
      Number(hasDensities(dataset)),
    ]);
  }

  private configureCanvas(): GPUCanvasContext {
    const context = this.canvas.getContext('webgpu')!;
    context.configure({ device: this.device!, format: 'bgra8unorm' });
    return context;
  }

  /** Gives the time that it took. */
  private async draw(
    viewport: Viewport,
    { band, bandCount, isShown, sampleCount, view }: Drawing,
  ): Promise<number> {
    const { shaders, ...textures } = this.volume!;
    const { queue } = this.device!;
    const width = Math.floor(this.images[0].width * this.scale);
    const height = Math.floor(this.images[0].height * this.scale);
    const firstLine = Math.round((height * band) / bandCount);
    const lastLine = Math.round((height * (band + 1)) / bandCount);
    const endSample = this.sample + sampleCount;
    const bindings: VolumeBindings = {
      bricks: textures.bricks.createView(),
      depth: textures.depth.createView(),
      labels: textures.labels.createView(),
      uniforms: this.uniforms,
      volume: textures.volume.createView(),
    };
    const encoder = this.device!.createCommandEncoder();
    const startPass = (
      entryPoint: string,
      target: GPUTexture,
      previous: GPUTexture,
      loadOp: GPULoadOp = 'clear',
    ) => {
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          { loadOp, storeOp: 'store', view: target.createView() },
        ],
      });
      pass.setPipeline(shaders.getPipeline(entryPoint, target.format));
      pass.setBindGroup(
        0,
        shaders.createBindGroup({
          ...bindings,
          opacity: textures.opacity.createView(),
          previous: previous.createView(),
        }),
      );
      return pass;
    };

    queue.writeBuffer(this.uniforms!, 0, this.computeUniforms(viewport, view));
    this.drawOpacity(encoder, viewport, view, bindings);

    for (let sample = this.sample; sample < endSample; sample++) {
      const pass = startPass(
        view.entryPoint,
        this.images[sample % 2],
        this.images[(sample + 1) % 2],
        band === 0 ? 'clear' : 'load',
      );
      pass.setScissorRect(0, firstLine, width, lastLine - firstLine);
      pass.draw(3, 1, 0, sample);
      pass.end();
    }

    if (isShown) {
      // Not in `init`, as another renderer may use the canvas by then
      this.context ??= this.configureCanvas();

      const pass = startPass(
        'present',
        this.context.getCurrentTexture(),
        this.images[(endSample - 1) % 2],
      );
      pass.draw(3, 1, 0, endSample - 1);
      pass.end();
    }

    const startTime = performance.now();
    queue.submit([encoder.finish()]);
    await queue.onSubmittedWorkDone();

    return performance.now() - startTime;
  }

  /** What stops the light depends on the view, not on the camera. */
  private drawOpacity(
    encoder: GPUCommandEncoder,
    { depth }: Viewport,
    { entryPoint, mode }: VolumeView,
    bindings: VolumeBindings,
  ): void {
    const volume = this.volume!;
    const hasDepth = mode === MODES.cut || mode === MODES.peel;
    const key = `${mode}-${hasDepth ? depth : ''}`;

    if (key !== volume.opacityKey && entryPoint === 'surfaces') {
      volume.opacityKey = key;
      volume.shaders.drawSlices(encoder, 'opacity', volume.opacity, bindings);
      volume.shaders.generateMipmaps(encoder, volume.opacity);
    }
  }

  /** Lets the other views use the GPU. */
  private finish(): void {
    this.isConverging = false;

    if (this.volume?.activeRenderer === this) {
      delete this.volume.activeRenderer;
    }
  }

  private getMovingScale({ pixelRatio }: Viewport): number {
    const { sampleTime = 0 } = this;
    return Math.max(
      MIN_SCALE / pixelRatio,
      Math.min(Math.sqrt(FRAME_BUDGET_MS / sampleTime), 1),
    );
  }

  /** Draws as many samples as possible before the given time, or a part of one. */
  private async renderSamples(
    viewport: Viewport,
    view: VolumeView,
    endTime: number,
  ): Promise<void> {
    const { band, sampleTime, scale } = this;

    if (sampleTime === undefined) {
      const testTime = await this.draw(viewport, {
        band: TEST_BAND_COUNT / 2,
        bandCount: TEST_BAND_COUNT,
        isShown: false,
        sampleCount: 1,
        view,
      });
      this.sampleTime = testTime * TEST_BAND_COUNT;
      return;
    }
    // A moving image is small enough to be drawn at once
    const bandCount = scale < 1 ? 1 : Math.ceil(sampleTime / BAND_BUDGET_MS);
    const isShown = band === bandCount - 1;
    const sampleCount = Math.min(
      view.samples - this.sample,
      Math.max(1, Math.floor((endTime - performance.now()) / sampleTime)),
    );

    this.drawingTime += await this.draw(viewport, {
      band,
      bandCount,
      isShown,
      sampleCount,
      view,
    });

    if (!isShown) {
      this.band++;
      return;
    }
    const measuredTime = this.drawingTime / sampleCount / scale ** 2;
    // An idle GPU needs a few frames to reach its full speed
    this.sampleTime =
      sampleTime +
      (measuredTime - sampleTime) * (measuredTime > sampleTime ? 0.1 : 0.5);
    this.band = 0;
    this.drawingTime = 0;
    this.sample += sampleCount;

    if (this.sample >= view.samples && !this.hasChanged) {
      this.finish();
    }
  }

  private resizeImages(): void {
    const { height, width } = this.canvas;

    if (this.images[0]?.width === width && this.images[0].height === height) {
      return;
    }
    this.images.forEach((image) => image.destroy());
    this.images = [0, 1].map(() =>
      this.device!.createTexture({
        format: 'rgba16float',
        size: [width, height],
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      }),
    );
  }
}
