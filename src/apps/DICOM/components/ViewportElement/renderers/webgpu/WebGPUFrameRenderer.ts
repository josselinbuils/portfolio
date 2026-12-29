import { type VOILUT } from '@/apps/DICOM/interfaces/VOILUT';
import { type Dataset } from '@/apps/DICOM/models/Dataset';
import { type Frame } from '@/apps/DICOM/models/Frame';
import { type Viewport } from '@/apps/DICOM/models/Viewport';

import { type Renderer } from '../Renderer';
import { getRenderingProperties } from '../utils/getRenderingProperties';
import { getVOILUT } from '../utils/getVOILUT';
import { validateCamera2D } from '../utils/validateCamera2D';
import shaders from './frameShaders.wgsl?raw';
import {
  acquireSharedResources,
  releaseSharedResources,
} from './utils/sharedResources';
import { WebGPUPlaneRenderer } from './WebGPUPlaneRenderer';

export class WebGPUFrameRenderer implements Renderer {
  private context?: GPUCanvasContext;
  private dataset?: Dataset;
  private device?: GPUDevice;
  private lut?: VOILUT;
  private pipeline?: GPURenderPipeline;
  /** For a tilted view. */
  private planeRenderer?: WebGPUPlaneRenderer;
  private texture?: { id: string; instance: GPUTexture };
  private unsubscribeToViewportUpdates?: () => void;

  constructor(private canvas: HTMLCanvasElement) {}

  destroy(): void {
    if (this.dataset !== undefined) {
      releaseSharedResources(this.dataset);
    }
    this.planeRenderer?.destroy();
    this.texture?.instance.destroy();
    this.unsubscribeToViewportUpdates?.();
    delete this.context;
    delete this.dataset;
    delete this.device;
    delete this.pipeline;
    delete this.planeRenderer;
    delete this.texture;
  }

  async init(viewport: Viewport): Promise<void> {
    const context = this.canvas.getContext('webgpu');

    if (context === null) {
      throw new Error('Unable to get WebGPU context.');
    }

    this.dataset = viewport.dataset;
    this.device = (await acquireSharedResources(this.dataset)).device;

    context.configure({
      device: this.device,
      format: 'bgra8unorm',
    });

    this.context = context;

    const shaderModule = this.device.createShaderModule({
      code: shaders,
      label: 'Shaders',
    });

    const bindGroupLayout = this.device.createBindGroupLayout({
      entries: (
        [
          { texture: { sampleType: 'sint' } },
          { buffer: { type: 'read-only-storage' } },
          { buffer: { type: 'uniform' } },
        ] satisfies Omit<GPUBindGroupLayoutEntry, 'binding' | 'visibility'>[]
      ).map((props, binding) => ({
        ...props,
        binding,
        visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX,
      })),
    });

    this.pipeline = this.device.createRenderPipeline({
      fragment: {
        entryPoint: 'fragment',
        module: shaderModule,
        targets: [{ format: 'bgra8unorm' }],
      },
      label: 'Render pipeline',
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [bindGroupLayout],
      }),
      vertex: {
        entryPoint: 'vertex',
        module: shaderModule,
      },
    });

    this.unsubscribeToViewportUpdates = viewport.onUpdate.subscribe((key) => {
      if (key === 'lutComponents') {
        delete this.lut;
      }
    });

    if (this.dataset.is3D) {
      this.planeRenderer = new WebGPUPlaneRenderer(this.canvas);
      await this.planeRenderer.init(viewport);
    }
  }

  render(viewport: Viewport): void {
    if (!viewport.showsFrame()) {
      this.planeRenderer?.render(viewport);
      return;
    }
    if (
      this.context === undefined ||
      this.device === undefined ||
      this.pipeline === undefined
    ) {
      return;
    }

    const { camera, dataset, height, width, windowCenter, windowWidth } =
      viewport;
    const frame = dataset.findClosestFrame(camera.lookPoint);
    const { columns, id, rescaleIntercept, rescaleSlope, rows } = frame;

    validateCamera2D(frame, camera);

    if (this.texture === undefined || this.texture.id !== id) {
      this.texture?.instance.destroy();
      this.texture = {
        id,
        instance: this.createTexture(frame),
      };
    }

    if (this.lut === undefined || this.lut.windowWidth !== windowWidth) {
      this.lut = getVOILUT(viewport);
    }

    const renderingProperties = getRenderingProperties(viewport);

    if (renderingProperties === undefined) {
      return;
    }

    const { viewportSpace } = renderingProperties;
    const { imageHeight, imageWidth, imageX0, imageY0 } = viewportSpace;

    // Convert dst pixel coordinates to clip space coordinates
    const clipX = (imageX0 / width) * 2 - 1;
    const clipY = (imageY0 / height) * -2 + 1;
    const clipWidth = (imageWidth / width) * 2;
    const clipHeight = (imageHeight / height) * -2;

    const bindGroup = this.device.createBindGroup({
      entries: [
        this.texture.instance.createView(),
        this.createBufferResource(
          new Float32Array(this.lut.table.flat()),
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        ),
        this.createBufferResource(
          new Float32Array([
            clipHeight,
            clipWidth,
            clipX,
            clipY,
            columns,
            rescaleIntercept,
            rescaleSlope,
            rows,
            windowCenter,
            windowWidth,
          ]),
        ),
      ].map((resource, binding) => ({ binding, resource })),
      layout: this.pipeline.getBindGroupLayout(0),
    });

    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          clearValue: { a: 1, b: 0, g: 0, r: 0 },
          loadOp: 'clear',
          storeOp: 'store',
          view: this.context.getCurrentTexture().createView(),
        },
      ],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(6);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  private createBufferResource(
    source: BufferSource,
    usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  ): GPUBufferBinding {
    if (this.device === undefined) {
      throw new Error('No device');
    }

    const buffer = this.device.createBuffer({ size: source.byteLength, usage });

    this.device.queue.writeBuffer(buffer, 0, source);

    return { buffer };
  }

  private createTexture(frame: Frame): GPUTexture {
    if (this.device === undefined) {
      throw new Error('No device');
    }
    if (frame.pixelData === undefined) {
      throw new Error('Frame does not contain pixel data');
    }

    const { columns, pixelData, rows } = frame;

    const texture = this.device.createTexture({
      dimension: '2d',
      format: 'r16sint',
      size: [columns, rows],
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    this.device.queue.writeTexture(
      { texture },
      pixelData as BufferSource,
      { bytesPerRow: columns * Int16Array.BYTES_PER_ELEMENT },
      { height: rows, width: columns },
    );

    return texture;
  }
}
