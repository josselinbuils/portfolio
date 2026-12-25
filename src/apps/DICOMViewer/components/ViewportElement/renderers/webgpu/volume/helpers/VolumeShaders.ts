import commonShaders from '../shaders/common.wgsl?raw';
import lightingShaders from '../shaders/lighting.wgsl?raw';
import pathTracingShaders from '../shaders/pathTracing.wgsl?raw';
import surfaceShaders from '../shaders/surfaces.wgsl?raw';
import textureShaders from '../shaders/textures.wgsl?raw';
import tissueShaders from '../shaders/tissues.wgsl?raw';

export type VolumeBindings = {
  bricks?: GPUTextureView;
  depth?: GPUTextureView;
  labels?: GPUTextureView;
  opacity?: GPUTextureView;
  previous?: GPUTextureView;
  uniforms?: GPUBuffer;
  volume: GPUTextureView;
};

const UNIFORMS_SIZE = 160;

/** The pipelines common to the 3D views of a device. */
export class VolumeShaders {
  private bindGroupLayout: GPUBindGroupLayout;
  private emptyImage: GPUTextureView;
  private emptyUniforms: GPUBuffer;
  private emptyVolume: GPUTextureView;
  private module: GPUShaderModule;
  private pipelines = new Map<string, GPURenderPipeline>();
  private sampler: GPUSampler;

  constructor(private device: GPUDevice) {
    const texture3D = { texture: { viewDimension: '3d' } } as const;

    this.bindGroupLayout = device.createBindGroupLayout({
      entries: [
        { buffer: {} },
        { sampler: {} },
        texture3D,
        texture3D,
        texture3D,
        texture3D,
        texture3D,
        { texture: { sampleType: 'unfilterable-float' as const } },
      ].map((entry, binding) => ({
        ...entry,
        binding,
        visibility: GPUShaderStage.FRAGMENT,
      })),
    });
    this.module = device.createShaderModule({
      code: [
        commonShaders,
        lightingShaders,
        surfaceShaders,
        tissueShaders,
        pathTracingShaders,
        textureShaders,
      ].join('\n'),
      label: 'Volume shaders',
    });
    this.sampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
    });
    this.emptyImage = device
      .createTexture({
        format: 'rgba32float',
        size: [1, 1],
        usage: GPUTextureUsage.TEXTURE_BINDING,
      })
      .createView();
    this.emptyUniforms = this.createUniforms();
    this.emptyVolume = device
      .createTexture({
        dimension: '3d',
        format: 'r8unorm',
        size: [1, 1, 1],
        usage: GPUTextureUsage.TEXTURE_BINDING,
      })
      .createView();
  }

  createBindGroup({
    bricks = this.emptyVolume,
    depth = this.emptyVolume,
    labels = this.emptyVolume,
    opacity = this.emptyVolume,
    previous = this.emptyImage,
    uniforms = this.emptyUniforms,
    volume,
  }: VolumeBindings): GPUBindGroup {
    return this.device.createBindGroup({
      entries: [
        { buffer: uniforms },
        this.sampler,
        volume,
        bricks,
        labels,
        depth,
        opacity,
        previous,
      ].map((resource, binding) => ({ binding, resource })),
      layout: this.bindGroupLayout,
    });
  }

  createUniforms(): GPUBuffer {
    return this.device.createBuffer({
      size: UNIFORMS_SIZE,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
    });
  }

  /** Draws each slice of a level of a 3D texture. */
  drawSlices(
    encoder: GPUCommandEncoder,
    entryPoint: string,
    texture: GPUTexture,
    bindings: VolumeBindings,
    level = 0,
  ): void {
    const bindGroup = this.createBindGroup(bindings);
    const view = texture.createView({ baseMipLevel: level, mipLevelCount: 1 });
    const depth = Math.max(1, texture.depthOrArrayLayers >> level);

    for (let depthSlice = 0; depthSlice < depth; depthSlice++) {
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          { depthSlice, loadOp: 'clear', storeOp: 'store', view },
        ],
      });
      pass.setPipeline(this.getPipeline(entryPoint, texture.format));
      pass.setBindGroup(0, bindGroup);
      pass.draw(3, 1, 0, depthSlice);
      pass.end();
    }
  }

  generateMipmaps(encoder: GPUCommandEncoder, texture: GPUTexture): void {
    for (let level = 1; level < texture.mipLevelCount; level++) {
      const volume = texture.createView({
        baseMipLevel: level - 1,
        mipLevelCount: 1,
      });
      this.drawSlices(encoder, 'downsample', texture, { volume }, level);
    }
  }

  getPipeline(entryPoint: string, format: GPUTextureFormat): GPURenderPipeline {
    const pipeline = this.pipelines.get(`${entryPoint}-${format}`);

    if (pipeline === undefined) {
      throw new Error(`Pipeline not loaded: ${entryPoint}, ${format}`);
    }
    return pipeline;
  }

  /** Compiles the pipelines without blocking the GPU. */
  async loadPipelines(
    format: GPUTextureFormat,
    entryPoints: string[],
  ): Promise<void> {
    await Promise.all(
      entryPoints.map(async (entryPoint) => {
        const { bindGroupLayout, device, module } = this;
        const key = `${entryPoint}-${format}`;

        if (!this.pipelines.has(key)) {
          this.pipelines.set(
            key,
            await device.createRenderPipelineAsync({
              fragment: { entryPoint, module, targets: [{ format }] },
              label: key,
              layout: device.createPipelineLayout({
                bindGroupLayouts: [bindGroupLayout],
              }),
              vertex: { entryPoint: 'fullscreen', module },
            }),
          );
        }
      }),
    );
  }
}
