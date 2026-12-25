import { type Dataset } from '@/apps/DICOMViewer/models/Dataset';
import { type Viewport } from '@/apps/DICOMViewer/models/Viewport';
import { V } from '@/apps/DICOMViewer/utils/math/Vector';

import { type Renderer } from '../../Renderer';
import {
  acquireSharedResources,
  releaseSharedResources,
} from '../utils/sharedResources';
import { MODES, VOLUME_VIEWS, type VolumeView } from './constants';
import { getSamplingPlan, type SamplingPlan } from './helpers/getSamplingPlan';
import {
  type PreparedVolume,
  VolumePreparation,
} from './helpers/VolumePreparation';
import { type VolumeBindings } from './helpers/VolumeShaders';

/** In several parts, in case the GPU is slow. */
const FIRST_SAMPLE_PLAN = { bands: 8, scale: 1 };
const FRAME_BUDGET_MS = 12;
/** To the right of the camera, above it and behind it. */
const LIGHT_POSITION = [-0.75, 0.75, 0.6];
const MIN_MOVING_SCALE = 0.35;
/** The path tracing is noisy: each image has these samples more than the last one. */
const NOISY_SAMPLES_STEP = 8;
/** The wheel and the sliders do not tell when they stop. */
const SETTLE_DELAY_MS = 150;

type Drawing = {
  /** Limits of the drawn part, from 0 to 1. */
  bottom: number;
  isMoving: boolean;
  isShown: boolean;
  scale: number;
  top: number;
  view: VolumeView;
};

/** Draws the 3D views, better and better once the camera is still. */
export class WebGPUVolumeRenderer implements Renderer {
  isConverging = false;

  private band = 0;
  private context?: GPUCanvasContext;
  private dataset?: Dataset;
  private device?: GPUDevice;
  private hasChanged = true;
  /** The mean of the samples, and the previous one that it is computed from. */
  private images: GPUTexture[] = [];
  private isBlank = true;
  private lastChangeTime = -Infinity;
  private movingScale = 0.6;
  /** Unknown until a sample has been measured. */
  private plan?: SamplingPlan;
  private sample = 0;
  private sampleTime = 0;
  private uniforms?: GPUBuffer;
  private unsubscribeToViewport?: () => void;
  private volume?: PreparedVolume;
  private wasDraft = false;

  constructor(private canvas: HTMLCanvasElement) {}

  destroy(): void {
    this.unsubscribeToViewport?.();
    this.images.forEach((image) => image.destroy());
    this.uniforms?.destroy();

    if (this.dataset !== undefined) {
      releaseSharedResources(this.dataset);
    }
    delete this.device;
    this.isConverging = false;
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
    const view = VOLUME_VIEWS[viewport.viewType]!;

    await Promise.all([
      shaders.loadPipelines('bgra8unorm', ['present']),
      shaders.loadPipelines('r8unorm', ['downsample', 'opacity']),
      shaders.loadPipelines('rgba32float', [
        view.entryPoint,
        ...(view.movingView ? [view.movingView.entryPoint, 'denoise'] : []),
      ]),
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

    const { draft } = viewport;
    const { hasChanged } = this;
    const time = performance.now();

    if (hasChanged) {
      this.hasChanged = false;
      this.resizeImages(viewport);
      this.lastChangeTime =
        this.isBlank || (this.wasDraft && !draft) ? -Infinity : time;
      this.wasDraft = draft;
      this.restart();
    }

    if (
      draft ||
      time - this.lastChangeTime < SETTLE_DELAY_MS ||
      (this.isBlank && view.movingView !== undefined)
    ) {
      this.isConverging = !draft;

      if (hasChanged) {
        await this.renderMovingImage(viewport, view.movingView ?? view);
      }
      return;
    }

    do {
      await this.renderBand(viewport, view);
    } while (
      this.isConverging &&
      !this.hasChanged &&
      performance.now() - time < FRAME_BUDGET_MS
    );
  }

  /** The camera, in the space of the shaders. */
  private computeUniforms(
    viewport: Viewport,
    { isMoving, scale, view }: Drawing,
  ): Float32Array<ArrayBuffer> {
    const { camera, dataset, depth, height, width } = viewport;
    const volume = dataset.volume!;
    const { dimensionsVoxels, firstVoxelCenter, orientation } = volume;
    const { scale: volumeScale, vessels } = this.volume!;
    const spacing = V(volume.voxelSpacing).scale(volumeScale);
    const rotate = (vector: number[]) =>
      orientation.map((axis) => V(axis).dot(vector));

    const direction = camera.getDirection();
    const [right, down, front] = camera.getWorldBasis().map(rotate);
    const origin = V(viewport.getWorldOrigin()).sub(firstVoxelCenter);
    const lightDirection = [right, V(down).neg(), V(front).neg()]
      .map((axis, i) => V(axis).scale(LIGHT_POSITION[i]))
      .reduce((sum, axis) => V(sum).add(axis));

    // Heights of the corners of the volume
    const up = rotate([0, 0, 1]);
    const sides = up.map((c, i) => c * (dimensionsVoxels[i] - 1) * spacing[i]);
    const [top, bottom] = [Math.max, Math.min].map((getLimit) =>
      sides.reduce((sum, side) => sum + getLimit(side, 0), 0),
    );

    return new Float32Array([
      ...V(rotate(origin)).scale(volumeScale),
      (camera.fieldOfView / height) * volumeScale,
      ...right,
      isMoving ? 0 : this.sample,
      ...down,
      view.mode,
      ...front,
      isMoving ? 1 : 0,
      ...dimensionsVoxels,
      scale,
      ...spacing,
      view.exposure ?? 0,
      ...up,
      top,
      ...V(lightDirection).normalize(),
      bottom,
      width,
      height,
      depth,
      // The lens of the path tracing, focused on the center of the volume
      camera.fieldOfView * volumeScale * 0.005,
      (volume.getOrientedDimensionMm(direction) / 2) * volumeScale,
      vessels?.minHU ?? 0,
      vessels?.level ?? 0,
      1 / volumeScale,
    ]);
  }

  private configureCanvas(): GPUCanvasContext {
    const context = this.canvas.getContext('webgpu')!;
    context.configure({ device: this.device!, format: 'bgra8unorm' });
    return context;
  }

  /** Draws a part of a sample, and gives the time that it took. */
  private async draw(viewport: Viewport, drawing: Drawing): Promise<number> {
    const { bottom, isShown, scale, top, view } = drawing;
    const { shaders, ...textures } = this.volume!;
    const { queue } = this.device!;
    const [image, otherImage] = [0, 1].map(
      (offset) => this.images[(this.sample + offset) % 2],
    );
    const width = Math.floor(viewport.width * scale);
    const height = Math.floor(viewport.height * scale);
    const firstLine = Math.round(height * top);
    const lineCount = Math.round(height * bottom) - firstLine;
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
      source: GPUTexture,
      target: GPUTexture,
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
          previous: source.createView(),
        }),
      );
      return pass;
    };

    queue.writeBuffer(
      this.uniforms!,
      0,
      this.computeUniforms(viewport, drawing),
    );
    this.drawOpacity(encoder, viewport, view, bindings);

    const pass = startPass(
      view.entryPoint,
      otherImage,
      image,
      top === 0 ? 'clear' : 'load',
    );
    pass.setScissorRect(0, firstLine, width, lineCount);
    pass.draw(3);
    pass.end();

    if (isShown) {
      // Not in `init`, as another renderer may use the canvas by then
      this.context ??= this.configureCanvas();

      if (view.movingView !== undefined) {
        // The next sample overwrites the other image anyway
        const denoisePass = startPass('denoise', image, otherImage);
        denoisePass.setScissorRect(0, 0, width, height);
        denoisePass.draw(3);
        denoisePass.end();
      }
      const presentPass = startPass(
        'present',
        view.movingView === undefined ? image : otherImage,
        this.context.getCurrentTexture(),
      );
      presentPass.draw(3);
      presentPass.end();
      this.isBlank = false;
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

    if (
      key !== volume.opacityKey &&
      ['surfaces', 'tissues'].includes(entryPoint)
    ) {
      volume.opacityKey = key;
      volume.shaders.drawSlices(encoder, 'opacity', volume.opacity, bindings);
      volume.shaders.generateMipmaps(encoder, volume.opacity);
    }
  }

  /** A sample is drawn in several parts, which leaves time for the page. */
  private async renderBand(
    viewport: Viewport,
    view: VolumeView,
  ): Promise<void> {
    const { bands, scale } = this.plan ?? FIRST_SAMPLE_PLAN;
    const isLastBand = this.band === bands - 1;
    const time = await this.draw(viewport, {
      bottom: (this.band + 1) / bands,
      isMoving: false,
      isShown:
        isLastBand &&
        (view.movingView === undefined ||
          (this.sample + 1) % NOISY_SAMPLES_STEP === 0),
      scale,
      top: this.band / bands,
      view,
    });

    this.sampleTime += time;
    this.isConverging = true;

    if (!isLastBand) {
      this.band++;
      return;
    }
    this.band = 0;
    this.sample++;

    const plan = getSamplingPlan(this.sampleTime / scale ** 2, view.samples);
    this.sampleTime = 0;

    if (this.plan === undefined && plan.scale < 1) {
      this.sample = 0;
      this.plan = plan;
    } else {
      this.plan = { ...plan, scale };
    }
    this.isConverging = this.sample < plan.samples;
  }

  private async renderMovingImage(
    viewport: Viewport,
    view: VolumeView,
  ): Promise<void> {
    const time = await this.draw(viewport, {
      bottom: 1,
      isMoving: true,
      isShown: true,
      scale: this.movingScale,
      top: 0,
      view,
    });

    // Slowly, as the time also depends on the angle
    const ratio = Math.sqrt(FRAME_BUDGET_MS / time);
    this.movingScale = Math.max(
      MIN_MOVING_SCALE,
      Math.min(1, this.movingScale * Math.max(0.85, Math.min(1.08, ratio))),
    );
  }

  private resizeImages({ height, width }: Viewport): void {
    if (this.images[0]?.width === width && this.images[0].height === height) {
      return;
    }
    this.images.forEach((image) => image.destroy());
    this.images = [0, 1].map(() =>
      this.device!.createTexture({
        format: 'rgba32float',
        size: [width, height],
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      }),
    );
    this.isBlank = true;
  }

  private restart(): void {
    this.band = 0;
    this.sample = 0;
    this.sampleTime = 0;
    delete this.plan;
  }
}
