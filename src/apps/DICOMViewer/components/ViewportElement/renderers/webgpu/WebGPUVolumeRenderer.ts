import { type VOILUT } from '@/apps/DICOMViewer/interfaces/VOILUT';
import { type Dataset } from '@/apps/DICOMViewer/models/Dataset';
import { type Viewport } from '@/apps/DICOMViewer/models/Viewport';
import { loadVOILUT } from '@/apps/DICOMViewer/utils/loadVOILUT';
import { V } from '@/apps/DICOMViewer/utils/math/Vector';

import { type Renderer } from '../Renderer';
import { getDefaultVOILUT } from '../utils/getDefaultVOILUT';
import { getRenderingProperties } from '../utils/getRenderingProperties';
import boneTextureUrl from './textures/bone.jpg';
import skinTextureUrl from './textures/skin.jpg';
import shaders from './volumeShaders.wgsl?raw';

export class WebGPUVolumeRenderer implements Renderer {
  private context?: GPUCanvasContext;
  private device?: GPUDevice;
  private keepTexture?: GPUTexture;
  private lut?: VOILUT;
  private pipeline?: GPURenderPipeline;
  private pixelDataTexture?: GPUTexture;
  private renderingTexture?: {
    name: string;
    texture: GPUTexture;
  };
  private unsubscribeToViewportUpdates?: () => void;

  constructor(private canvas: HTMLCanvasElement) {
    if (!('gpu' in navigator)) {
      throw new Error('WebGPU not supported on this browser.');
    }
  }

  // TODO create Image CoordinateSpace class
  private static getImageWorldBasis(viewport: Viewport): number[][] {
    const { camera, dataset } = viewport;
    const cameraBasis = camera.getWorldBasis();
    const horizontalVoxelSpacing = Math.abs(
      V(dataset.voxelSpacing).dot(cameraBasis[0]),
    );
    const verticalVoxelSpacing = Math.abs(
      V(dataset.voxelSpacing).dot(cameraBasis[1]),
    );

    return [
      V(cameraBasis[0]).scale(horizontalVoxelSpacing),
      V(cameraBasis[1]).scale(verticalVoxelSpacing),
    ];
  }

  destroy(): void {
    this.device?.destroy();
    this.keepTexture?.destroy();
    this.pixelDataTexture?.destroy();
    this.renderingTexture?.texture.destroy();
    this.unsubscribeToViewportUpdates?.();
    delete this.context;
    delete this.device;
    delete this.pipeline;
    delete this.keepTexture;
    delete this.pixelDataTexture;
    delete this.renderingTexture;
  }

  async init(viewport: Viewport): Promise<void> {
    const adapter = await navigator.gpu.requestAdapter();

    if (!adapter) {
      throw new Error('No appropriate GPUAdapter found.');
    }

    this.device = await adapter.requestDevice();

    const context = this.canvas.getContext('webgpu');

    if (context === null) {
      throw new Error('Unable to get WebGPU context.');
    }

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
          { texture: { sampleType: 'sint', viewDimension: '3d' } },
          { texture: { sampleType: 'float', viewDimension: '2d' } },
          { buffer: { type: 'read-only-storage' } },
          { buffer: { type: 'read-only-storage' } },
          { buffer: { type: 'uniform' } },
          { buffer: { type: 'uniform' } },
          { buffer: { type: 'uniform' } },
          { buffer: { type: 'uniform' } },
          { buffer: { type: 'uniform' } },
          { texture: { sampleType: 'uint', viewDimension: '3d' } },
        ] satisfies Omit<GPUBindGroupLayoutEntry, 'binding' | 'visibility'>[]
      ).map((props, binding) => ({
        ...props,
        binding,
        visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX,
      })),
    });

    this.pipeline = this.device.createRenderPipeline({
      fragment: {
        entryPoint: viewport.is3D() ? 'fragment3D' : 'fragmentMPR',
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
  }

  async render(viewport: Viewport): Promise<void> {
    if (
      this.context === undefined ||
      this.device === undefined ||
      this.pipeline === undefined
    ) {
      return;
    }

    const { camera, dataset, height, width, windowWidth } = viewport;

    if (this.pixelDataTexture === undefined) {
      this.pixelDataTexture = this.createTexture(dataset);
    }

    if (this.keepTexture === undefined) {
      this.keepTexture = this.createKeepTexture(dataset);
    }

    if (viewport.viewType === 'skin') {
      if (this.renderingTexture?.name !== 'skin') {
        this.renderingTexture = {
          name: 'skin',
          texture: await this.createTextureFromImage(skinTextureUrl),
        };
      }
    } else if (viewport.viewType === 'bones') {
      if (this.renderingTexture?.name !== 'bone') {
        this.renderingTexture = {
          name: 'bone',
          texture: await this.createTextureFromImage(boneTextureUrl),
        };
      }
    } else if (this.renderingTexture?.name !== 'empty') {
      this.renderingTexture = {
        name: 'empty',
        texture: await this.createTextureFromImage(
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        ),
      };
    }

    if (this.lut === undefined || this.lut.windowWidth !== windowWidth) {
      this.lut =
        viewport.lutComponents !== undefined
          ? loadVOILUT(viewport.lutComponents, windowWidth)
          : getDefaultVOILUT(windowWidth);
    }

    const renderingProperties = getRenderingProperties(viewport);

    if (renderingProperties === undefined) {
      return;
    }

    const { boundedViewportSpace, imageSpace, leftLimit, rightLimit } =
      renderingProperties;

    const { imageHeight, imageWidth, imageX0, imageY0 } = boundedViewportSpace;

    const { displayHeight, displayWidth } = imageSpace;
    let [xAxis, yAxis] = WebGPUVolumeRenderer.getImageWorldBasis(viewport);

    const volume = dataset.volume!;
    const { firstVoxelCenter, orientation, voxelSpacing } = volume;
    const direction = camera.getDirection();
    const depthVoxels = volume.getOrientedDimensionVoxels(direction);

    xAxis = V(xAxis).scale(displayWidth / imageWidth);
    yAxis = V(yAxis).scale(displayHeight / imageHeight);

    // 3D rendering properties
    // Mode discriminator read by fragment3D: bones 1.1, skin 100,
    // tissues 1000 (HU colormap DVR — see volumeShaders.wgsl).
    const targetRatio =
      viewport.viewType === 'bones'
        ? 1.1
        : viewport.viewType === 'tissues'
          ? 1000
          : 100;
    const correctionVector = V(direction).scale(
      -volume.getOrientedDimensionMm(direction) / 2 - 500,
    );
    const lightPoint = V(volume.center).add(correctionVector);

    // Convert dst pixel coordinates to clip space coordinates
    const clipX = (imageX0 / width) * 2 - 1;
    const clipY = (imageY0 / height) * -2 + 1;
    const clipWidth = (imageWidth / width) * 2;
    const clipHeight = (imageHeight / height) * -2;

    const draft = viewport.draft && viewport.is3D();

    const bindGroup = this.device.createBindGroup({
      entries: [
        this.pixelDataTexture.createView(),
        this.renderingTexture.texture.createView(),
        this.createBufferResource(
          new Float32Array(
            dataset.frames
              .map((frame) =>
                align([
                  frame.columns,
                  frame.imageOrientation[0],
                  frame.imageOrientation[1],
                  frame.imagePosition,
                  frame.rescaleIntercept,
                  frame.rescaleSlope,
                  frame.rows,
                ]),
              )
              .flat(),
          ),
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        ),
        this.createBufferResource(
          new Float32Array(this.lut.table.flat()),
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        ),
        this.createBufferResource(
          new Float32Array(align([camera.eyePoint, direction])),
        ),
        this.createBufferResource(new Float32Array(align([xAxis, yAxis]))),
        this.createBufferResource(
          new Float32Array(
            align([
              clipHeight,
              clipWidth,
              clipX,
              clipY,
              draft ? 1 : 0,
              leftLimit,
              lightPoint,
              rightLimit,
              targetRatio,
            ]),
          ),
        ),
        this.createBufferResource(
          new Float32Array(align([viewport.getWorldOrigin()])),
        ),
        this.createBufferResource(
          new Float32Array(
            align([
              depthVoxels,
              firstVoxelCenter,
              orientation[2],
              voxelSpacing,
            ]),
          ),
        ),
        this.keepTexture.createView(),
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

  private createKeepTexture(dataset: Dataset): GPUTexture {
    if (this.device === undefined) {
      throw new Error('No device');
    }

    const [width, height, depth] = dataset.volume!.dimensionsVoxels;
    const sliceSize = width * height;
    const merged = new Uint8Array(sliceSize * depth);

    dataset.frames.forEach(({ bodyMask }, index) => {
      if (bodyMask === undefined) {
        merged.fill(1, index * sliceSize, (index + 1) * sliceSize);
      } else {
        merged.set(bodyMask, index * sliceSize);
      }
    });

    const texture = this.device.createTexture({
      dimension: '3d',
      format: 'r8uint',
      size: [width, height, depth],
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    this.device.queue.writeTexture(
      { texture },
      merged,
      { bytesPerRow: width, rowsPerImage: height },
      { depthOrArrayLayers: depth, height, width },
    );

    return texture;
  }

  private createTexture(dataset: Dataset): GPUTexture {
    if (this.device === undefined) {
      throw new Error('No device');
    }

    const { dimensionsVoxels } = dataset.volume!;

    const pixelDataMerged = new Int16Array(
      dimensionsVoxels[0] * dimensionsVoxels[1] * dimensionsVoxels[2],
    );

    dataset.frames.forEach(({ pixelData }, index) => {
      if (pixelData === undefined) {
        throw new Error(`Frame ${index} does not contain pixel data.`);
      }
      pixelDataMerged.set(pixelData, index * pixelData.length);
    });

    const texture = this.device.createTexture({
      dimension: '3d',
      format: 'r16sint',
      size: dimensionsVoxels,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    this.device.queue.writeTexture(
      { texture },
      pixelDataMerged,
      {
        bytesPerRow: dimensionsVoxels[0] * Int16Array.BYTES_PER_ELEMENT,
        rowsPerImage: dimensionsVoxels[1],
      },
      {
        depthOrArrayLayers: dimensionsVoxels[2],
        height: dimensionsVoxels[1],
        width: dimensionsVoxels[0],
      },
    );

    return texture;
  }

  private async createTextureFromImage(url: string): Promise<GPUTexture> {
    if (this.device === undefined) {
      throw new Error('No device');
    }

    const response = await fetch(url);
    const blob = await response.blob();
    const source = await createImageBitmap(blob);
    const textureDescriptor: GPUTextureDescriptor = {
      dimension: '2d',
      format: 'rgba8unorm',
      size: { height: source.height, width: source.width },
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST,
    };
    const texture = this.device.createTexture(textureDescriptor);

    this.device.queue.copyExternalImageToTexture(
      { source },
      { texture },
      textureDescriptor.size,
    );

    return texture;
  }
}

/*
 * See https://www.w3.org/TR/WGSL/#address-space-layout-constraints.
 *
 * Type      Align    Size
 * f32           4       4
 * i32           4       4
 * u32           4       4
 * vec2          8       8
 * vec3         16      12
 * vec4         16      16
 * mat2x2        8      16
 * mat3x3       16      48
 * mat4x4       16      64
 */
function align(input: (number | number[])[]): number[] {
  const aligned: number[] = [];

  for (const entry of input) {
    if (typeof entry === 'number') {
      aligned.push(entry);
    } else if (entry.length === 3) {
      while (aligned.length % 4 > 0) {
        aligned.push(0);
      }
      aligned.push(...entry);
    } else {
      throw new Error(`Unmanaged entry type: ${entry.join(',')}.`);
    }
  }
  while (aligned.length % 4 > 0) {
    aligned.push(0);
  }
  return aligned;
}
