import {
  AmbientLight,
  Box3,
  CanvasTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

import { getCabinFieldOfView } from '../../../utils/getCabinFieldOfView';
import { loadModel } from '../../../utils/loadModel';
import { type Cabin } from '../../../vehicles';
import { type Contender } from '../engine/Game';
import { type Dashboard, type Racer } from '../racers';
import { SUN_COLOR, SUN_DIRECTION, SUN_INTENSITY } from './createSky';
import { drawSpeed, SPEED_SCREEN } from './drawSpeed';
import { getEngineSpeed } from './getEngineSpeed';
import { getSteering } from './RacerModel';

/** What the dials show from one end to the other. */
const DIALS = { angle: 4.4, engineSpeed: 8000, speed: 240 };
/** Of the eyes, in radians. */
const LOOK = { pitch: -0.1, turn: 0.22, yaw: -0.09 };
/** What the mirrors show of the picture of what is behind: the middle, and the width. */
const MIRRORS: Record<string, [middle: number, width: number]> = {
  mirror: [0.5, 0.36],
  mirror_left: [0.72, 0.3],
  mirror_right: [0.28, 0.3],
};
/** The picture of what is behind. */
const REAR = { fieldOfView: 30, height: 288, width: 1024 };
/** Around the driver, in metres. */
const SHADOW_RANGE = 1.7;
/** Between the steering wheel and the front wheels. */
const STEERING_RATIO = 11;

/** What the driver of a car sees of it. It is drawn over the track. */
export class CabinView {
  private readonly cabin = new Group();
  private readonly camera = new PerspectiveCamera(60, 1, 0.03, 12);
  private glance = 0;
  private hasSpeedScreen = false;
  private isRearReady = false;
  private readonly rear = new WebGLRenderTarget(REAR.width, REAR.height, {
    type: HalfFloatType,
  });
  private readonly rearCamera = new PerspectiveCamera(
    REAR.fieldOfView,
    REAR.width / REAR.height,
    0.5,
    900,
  );
  private readonly scene = new Scene();
  private readonly screen = document.createElement('canvas');
  private readonly screenTexture = new CanvasTexture(this.screen);
  private readonly sun = new DirectionalLight(SUN_COLOR, SUN_INTENSITY);

  private constructor(
    private readonly eye: Vector3,
    private readonly dashboard: Dashboard,
    private readonly model: Object3D,
    environment: Texture,
  ) {
    const { cabin, scene, sun } = this;
    const display = model.getObjectByName('display');

    model.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    for (const [name, [middle, width]] of Object.entries(MIRRORS)) {
      model.getObjectByName(name)?.traverse((object) => {
        if (object instanceof Mesh) {
          this.reflect(object as Mesh, middle, width);
        }
      });
    }
    if (display) {
      display.removeFromParent();
      model.add(this.createSpeedScreen(display));
      this.hasSpeedScreen = true;
    }
    cabin.matrixAutoUpdate = false;
    cabin.add(model);

    sun.castShadow = true;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.006;
    sun.shadow.mapSize.setScalar(1024);
    Object.assign(sun.shadow.camera, {
      bottom: -SHADOW_RANGE,
      far: 8,
      left: -SHADOW_RANGE,
      near: 0.5,
      right: SHADOW_RANGE,
      top: SHADOW_RANGE,
    });
    scene.environment = environment;
    scene.environmentIntensity = 0.7;
    scene.add(cabin, sun, sun.target, new AmbientLight('#fff1dd', 3));
  }

  static async load(
    { eye, modelUrl }: Cabin,
    { dashboard }: Racer,
    environment: Texture,
  ): Promise<CabinView> {
    return new CabinView(
      new Vector3(...eye),
      dashboard!,
      await loadModel(modelUrl),
      environment,
    );
  }

  dispose(): void {
    this.rear.dispose();
  }

  /** Looks at the road from the seat, after a time in seconds. */
  look(
    { motion }: Contender,
    trackCamera: PerspectiveCamera,
    time: number,
  ): void {
    const { cabin, camera } = this;
    const { aspect } = trackCamera;

    this.glance +=
      (-LOOK.turn * motion.turnRate - this.glance) * (1 - Math.exp(-4 * time));
    camera.position.copy(this.eye).applyMatrix4(cabin.matrix);
    camera.rotation.set(
      // Less of the ceiling on the screens that are higher than wide
      LOOK.pitch - (aspect < 1 ? 0.13 : 0),
      Math.PI + LOOK.yaw + this.glance,
      0,
      'YXZ',
    );
    camera.quaternion.premultiply(this.rearCamera.quaternion);
    camera.aspect = aspect;
    camera.fov = getCabinFieldOfView(aspect);
    camera.updateProjectionMatrix();
    trackCamera.position.copy(camera.position);
    trackCamera.quaternion.copy(camera.quaternion);
    trackCamera.fov = camera.fov;
  }

  /** Draws the track as the driver sees it, then the car around. */
  render(
    renderer: WebGLRenderer,
    track: Scene,
    trackCamera: PerspectiveCamera,
  ) {
    const { camera, rear, rearCamera, scene } = this;
    const { shadowMap, xr } = renderer;
    const isInVr = xr.isPresenting;
    const target = renderer.getRenderTarget();

    // One picture out of two in a headset, which needs many more of them
    this.isRearReady = isInVr && !this.isRearReady;

    if (!this.isRearReady) {
      xr.enabled = false;
      renderer.setRenderTarget(rear);
      renderer.render(track, rearCamera);
      renderer.setRenderTarget(target);
      xr.enabled = isInVr;
      // The same shadows are fine for the track
      shadowMap.autoUpdate = false;
    }
    renderer.render(track, trackCamera);
    shadowMap.autoUpdate = true;

    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, isInVr ? trackCamera : camera);
    renderer.autoClear = true;
  }

  /** Puts everything where the chassis is. */
  update({ figures, motion }: Contender, chassis: Object3D): void {
    const { cabin, eye, rearCamera, sun } = this;
    const { dialTilt, steeringTilt } = this.dashboard;
    const speed = Math.abs(motion.speed);

    chassis.updateWorldMatrix(true, false);
    cabin.matrix.copy(chassis.matrixWorld);
    cabin.updateMatrixWorld(true);

    // A camera looks at -z, which is the back of the car
    rearCamera.position.set(0, 1.1, -0.9).applyMatrix4(cabin.matrix);
    chassis.getWorldQuaternion(rearCamera.quaternion);
    sun.target.position.copy(eye).applyMatrix4(cabin.matrix);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIRECTION, 4);

    this.turn(
      'steering_wheel',
      steeringTilt,
      -STEERING_RATIO * getSteering(motion),
    );
    this.turn(
      'speed_needle',
      dialTilt,
      (-DIALS.angle * speed * 3.6) / DIALS.speed,
    );
    this.turn(
      'engine_needle',
      dialTilt,
      (-DIALS.angle * getEngineSpeed(speed)) / DIALS.engineSpeed,
    );
    if (this.hasSpeedScreen) {
      drawSpeed(this.screen, speed * 3.6, figures.topSpeed * 3.6);
      this.screenTexture.needsUpdate = true;
    }
  }

  /** Instead of what the model shows there. */
  private createSpeedScreen(display: Object3D): Mesh {
    const { screen, screenTexture } = this;
    const size = new Box3().setFromObject(display).getSize(new Vector3());
    const plane = new Mesh(
      new PlaneGeometry(size.x, size.y),
      new MeshBasicMaterial({ map: screenTexture }),
    );
    Object.assign(screen, SPEED_SCREEN);
    screenTexture.colorSpace = SRGBColorSpace;
    plane.position.copy(display.position);
    plane.rotation.set(
      -MathUtils.degToRad(this.dashboard.dialTilt),
      Math.PI,
      0,
      'YXZ',
    );
    plane.translateZ(0.002);

    return plane;
  }

  private reflect(mesh: Mesh, middle: number, width: number): void {
    const { geometry } = mesh;
    const { position } = geometry.attributes;
    geometry.computeBoundingBox();

    const box = geometry.boundingBox!;
    const center = box.getCenter(new Vector3());
    const scale = width / box.getSize(new Vector3()).x;
    const uvs = Array.from({ length: position.count }, (_, index) => [
      middle + (position.getX(index) - center.x) * scale,
      0.45 +
        ((position.getY(index) - center.y) * scale * REAR.width) / REAR.height,
    ]);
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs.flat(), 2));
    mesh.material = new MeshBasicMaterial({ map: this.rear.texture });
  }

  /** Around what goes from the middle of something to the driver. */
  private turn(name: string, tilt: number, angle: number): void {
    const radians = MathUtils.degToRad(tilt);

    this.model
      .getObjectByName(name)
      ?.quaternion.setFromAxisAngle(
        new Vector3(0, Math.sin(radians), -Math.cos(radians)),
        angle,
      );
  }
}
