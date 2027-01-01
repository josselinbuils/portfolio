import {
  EquirectangularReflectionMapping,
  Group,
  MathUtils,
  Mesh,
  type MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
  PerspectiveCamera,
  Scene,
  ShaderChunk,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { type Size } from '@/platform/interfaces/Size';

import lightUrl from '../../../assets/light.webp';
import { PICTURE, type View } from '../../../utils/getView';
import { type Vehicle } from '../../../vehicles';
import { createFloor } from './createFloor';

type LoadedVehicle = { model: Object3D; shade: Texture };

/** The one that took the pictures of the garage. */
const CAMERA = { fov: 40.46, height: 1.6, slope: 0.049, z: 8.6 };
const ENTRANCE_ANGLE = 0.9;
const ENTRANCE_MS = 1500;
const EXPOSURE = 1.1;
/** What one stands for in the picture of the light around. */
const LIGHT_INTENSITY = 16;
const PIXEL_RATIO_MAX = 2;

/** The alpha of the colors is the part of the light of the garage that gets there. */
const OCCLUSION = ShaderChunk.aomap_fragment
  .replace('#ifdef USE_AOMAP', '#if 1')
  .replace(
    /float ambientOcclusion = .+;/,
    'float ambientOcclusion = vColor.a;',
  );
/** The color of a glass is what it lets through, and what it reflects is as visible as on any other material. */
const GLASS = `
  float cover = min(1.0 - luminance(diffuseColor.rgb) + luminance(totalSpecular), 1.0);
  gl_FragColor = vec4(totalSpecular / max(cover, 0.01), cover);
`;

/** A vehicle that turns on the floor of the garage, over its picture. */
export class VehicleScene {
  private angle = 0;
  private animationId = 0;
  private readonly camera = new PerspectiveCamera(
    CAMERA.fov,
    PICTURE.width / PICTURE.height,
    0.5,
    40,
  );
  private readonly floor = createFloor();
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly renderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
  });
  private readonly scene = new Scene();
  private readonly stand = new Group();
  private readonly textureLoader = new TextureLoader();
  private vehicle?: Vehicle;
  private readonly vehicles = new Map<string, Promise<LoadedVehicle>>();
  private readonly whenLit = this.loadLight();

  constructor(container: HTMLElement) {
    const { camera, renderer, scene, stand } = this;
    const { height, slope, z } = CAMERA;

    camera.position.set(0, height, z);
    camera.lookAt(0, height - slope * z, 0);
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    scene.add(stand);
    container.append(renderer.domElement);
  }

  dispose(): void {
    this.vehicle = undefined;
    cancelAnimationFrame(this.animationId);
    // Also frees the geometries, materials and textures
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  setView({ height, width }: Size, { left, scale, top }: View): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, PIXEL_RATIO_MAX));
    this.renderer.setSize(width, height);
    this.camera.setViewOffset(
      PICTURE.width * scale,
      PICTURE.height * scale,
      -left,
      -top,
      width,
      height,
    );
    this.render();
  }

  /** Resolves once it is there, or once another one is asked. */
  async show(vehicle: Vehicle): Promise<void> {
    this.vehicle = vehicle;

    const [{ model, shade }] = await Promise.all([
      this.load(vehicle),
      this.whenLit,
    ]);

    if (this.vehicle !== vehicle) {
      return;
    }
    const { turn, x, z } = vehicle.stand;

    this.floor.setShade(shade);
    this.stand.clear();
    this.stand.add(model, this.floor.mesh);
    this.stand.position.set(x, 0, z);
    this.enter(turn);
  }

  turn(angle: number): void {
    cancelAnimationFrame(this.animationId);
    this.setAngle(this.angle + angle);
  }

  private enter(finalAngle: number): void {
    const startTime = performance.now();
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : ENTRANCE_MS;
    const step = () => {
      const progress = duration
        ? Math.min((performance.now() - startTime) / duration, 1)
        : 1;

      this.setAngle(finalAngle - ENTRANCE_ANGLE * (1 - progress) ** 3);

      if (progress < 1) {
        this.animationId = requestAnimationFrame(step);
      }
    };

    cancelAnimationFrame(this.animationId);
    step();
  }

  private load(vehicle: Vehicle): Promise<LoadedVehicle> {
    const { id, modelUrl, shadeUrl } = vehicle;
    const loading =
      this.vehicles.get(id) ??
      Promise.all([
        this.loader.loadAsync(modelUrl),
        this.textureLoader.loadAsync(shadeUrl),
      ]).then(([{ scene }, shade]) => ({ model: prepareModel(scene), shade }));

    this.vehicles.set(id, loading);
    // Another try is then possible
    loading.catch(() => this.vehicles.delete(id));

    return loading;
  }

  private async loadLight(): Promise<void> {
    const light = await this.textureLoader.loadAsync(lightUrl);

    light.colorSpace = SRGBColorSpace;
    light.mapping = EquirectangularReflectionMapping;
    this.scene.environment = light;
    this.scene.environmentIntensity = LIGHT_INTENSITY;
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private setAngle(angle: number): void {
    this.angle = MathUtils.euclideanModulo(angle, 2 * Math.PI);
    this.stand.rotation.y = this.angle;
    this.render();
  }
}

function prepareMaterial(material: MeshStandardMaterial): void {
  const isGlass = material.name === 'glass';

  material.customProgramCacheKey = () => `garage-${isGlass}`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <aomap_fragment>', OCCLUSION)
      .replace(
        '#include <opaque_fragment>',
        isGlass ? GLASS : '#include <opaque_fragment>',
      );
  };
}

function prepareModel(model: Object3D): Object3D {
  model.traverse((object) => {
    if (object instanceof Mesh) {
      prepareMaterial(object.material as MeshStandardMaterial);
    }
  });
  return model;
}
