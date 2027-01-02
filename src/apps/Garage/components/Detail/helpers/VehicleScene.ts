import {
  BackSide,
  EquirectangularReflectionMapping,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  WebGLRenderer,
} from 'three';

import { type Size } from '@/platform/interfaces/Size';

import lightUrl from '../../../assets/light.webp';
import { getCabinFieldOfView } from '../../../utils/getCabinFieldOfView';
import { type Area, PICTURE, type View } from '../../../utils/getView';
import { loadModel } from '../../../utils/loadModel';
import { loadPicture } from '../../../utils/loadPicture';
import { FRONT, WHOLE } from '../../../utils/surroundings';
import { type Cabin, type Vehicle } from '../../../vehicles';
import { createFloor } from './createFloor';

/** The one that took the pictures of the garage. */
const CAMERA = { fov: 40.46, height: 1.6, slope: 0.049, z: 8.6 };
const ENTRANCE_ANGLE = 0.9;
const ENTRANCE_MS = 1500;
const EXPOSURE = 1.1;
/** What one stands for in the picture of the light around. */
const LIGHT_INTENSITY = 16;
/** Towards the middle of the dashboard, in radians. */
const LOOK = { pitch: -0.16, yaw: -0.14 };
/** As far up or down as a head goes. */
const PITCH_MAX = 1.1;
const PIXEL_RATIO_MAX = 2;

/** A vehicle that turns on the floor of the garage, over its picture, or what its driver sees. */
export class VehicleScene {
  private angle = 0;
  private animationId = 0;
  private readonly camera = new PerspectiveCamera(
    CAMERA.fov,
    PICTURE.width / PICTURE.height,
    0.5,
    40,
  );
  /** The one of the driver. */
  private readonly eye = new PerspectiveCamera(60, 1, 0.03, 20);
  private readonly floor = createFloor();
  /** The sharp picture is over the one of everything around. */
  private readonly front = createSurroundings(FRONT, 9);
  private readonly inside = new Scene();
  private isInside = false;
  private readonly loads = new Map<string, Promise<unknown>>();
  private readonly renderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
  });
  private readonly scene = new Scene();
  private readonly stand = new Group();
  private readonly surroundings = createSurroundings(WHOLE, 10);
  /** The model or the picture that is asked. */
  private url?: string;
  private readonly whenLit = this.loadLight();

  constructor(container: HTMLElement) {
    const { camera, eye, front, inside, renderer, scene, stand, surroundings } =
      this;
    const { height, slope, z } = CAMERA;

    camera.position.set(0, height, z);
    camera.lookAt(0, height - slope * z, 0);
    eye.rotation.order = 'YXZ';
    inside.add(surroundings, front);
    // Its edges fade
    front.material.transparent = true;
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    scene.add(stand);
    container.append(renderer.domElement);
  }

  dispose(): void {
    this.url = undefined;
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
    this.eye.aspect = width / height;
    this.eye.fov = getCabinFieldOfView(width / height);
    this.eye.updateProjectionMatrix();
    this.render();
  }

  /** Resolves once it is there, or once something else is asked. */
  async show(vehicle: Vehicle, isInside: boolean): Promise<void> {
    if (isInside && vehicle.cabin) {
      await this.showInside(vehicle.cabin);
    } else {
      await this.showOutside(vehicle);
    }
  }

  /** Turns the vehicle, or the head of its driver the other way. */
  turn(angle: number, slope = 0): void {
    if (this.isInside) {
      const { rotation } = this.eye;

      rotation.y += angle;
      rotation.x = MathUtils.clamp(rotation.x + slope, -PITCH_MAX, PITCH_MAX);
      this.render();
    } else {
      cancelAnimationFrame(this.animationId);
      this.setAngle(this.angle + angle);
    }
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

  /** Only once, unless it fails. */
  private load<T>(url: string, load: (url: string) => Promise<T>): Promise<T> {
    const loading = this.loads.get(url) ?? load(url);

    this.loads.set(url, loading);
    loading.catch(() => this.loads.delete(url));

    return loading as Promise<T>;
  }

  private async loadLight(): Promise<void> {
    const light = await loadTexture(lightUrl);

    light.colorSpace = SRGBColorSpace;
    light.mapping = EquirectangularReflectionMapping;
    this.scene.environment = light;
    this.scene.environmentIntensity = LIGHT_INTENSITY;
  }

  private render(): void {
    if (this.isInside) {
      this.renderer.render(this.inside, this.eye);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private setAngle(angle: number): void {
    this.angle = MathUtils.euclideanModulo(angle, 2 * Math.PI);
    this.stand.rotation.y = this.angle;
    this.render();
  }

  /** What is light first, then what is sharp. */
  private async showInside({ frontUrl, insideUrl }: Cabin): Promise<void> {
    const { eye, front, surroundings } = this;
    this.url = insideUrl;

    const picture = await this.load(insideUrl, loadPicture);

    if (this.url !== insideUrl) {
      return;
    }
    cancelAnimationFrame(this.animationId);

    if (surroundings.material.map !== picture) {
      // The graphics card only keeps the ones of a car
      surroundings.material.map?.dispose();
      front.material.map?.dispose();
    }
    surroundings.material.map = picture;
    front.visible = false;
    eye.rotation.set(LOOK.pitch, Math.PI + LOOK.yaw, 0);
    this.isInside = true;
    this.render();

    this.load(frontUrl, loadPicture).then(
      (sharpPicture) => {
        if (this.url === insideUrl) {
          front.material.map = sharpPicture;
          front.visible = true;
          this.render();
        }
      },
      // The other one is enough
      (error: unknown) => console.error(error),
    );
  }

  private async showOutside({
    modelUrl,
    shadeUrl,
    stand: place,
  }: Vehicle): Promise<void> {
    const { floor, stand } = this;
    this.url = modelUrl;

    const [model, shade] = await Promise.all([
      this.load(modelUrl, loadModel),
      this.load(shadeUrl, loadTexture),
      this.whenLit,
    ]);

    if (this.url !== modelUrl) {
      return;
    }
    this.isInside = false;
    floor.setShade(shade);
    stand.clear();
    stand.position.set(place.x, 0, place.z);
    stand.add(model, floor.mesh);
    this.enter(place.turn);
  }
}

/** A part of a picture of everything around the eyes. */
function createSurroundings(
  { height, width, x, y }: Area,
  radius: number,
): Mesh<SphereGeometry, MeshBasicMaterial> {
  const surroundings = new Mesh(
    new SphereGeometry(
      radius,
      64,
      32,
      2 * Math.PI * x,
      2 * Math.PI * width,
      Math.PI * (1 - y - height),
      Math.PI * height,
    ),
    new MeshBasicMaterial({ side: BackSide, toneMapped: false }),
  );
  // As the directions of the picture
  surroundings.scale.z = -1;

  return surroundings;
}

function loadTexture(url: string): Promise<Texture> {
  return new TextureLoader().loadAsync(url);
}
