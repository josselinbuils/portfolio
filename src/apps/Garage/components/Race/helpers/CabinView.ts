import {
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

import { type Size } from '@/platform/interfaces/Size';

import { getCabinFieldOfView } from '../../../utils/getCabinFieldOfView';
import { type Cabin } from '../../../vehicles';
import { type Contender } from '../engine/Game';
import { type Dashboard, type Racer } from '../racers';
import {
  createSky,
  SUN_COLOR,
  SUN_DIRECTION,
  SUN_INTENSITY,
} from './createSky';
import { drawGear, GEAR_SCREEN } from './drawGear';
import { drawMap, MAP_SCREEN } from './drawMap';
import { drawSpeed, type Drive, SPEED_SCREEN } from './drawSpeed';
import { getPower } from './getPower';
import { loadCabin, REFLECTION_PLACE, SKY_LIGHT } from './loadCabin';
import { getSteering } from './RacerModel';

/** What a turn per minute and a km/h turn the needles by, in radians. */
const DIALS = { engine: 4.552 / 8000, speed: 4.712 / 240 };
/** Of the eyes, in radians. */
const LOOK = { pitch: -0.1, turn: 0.22, yaw: -0.09 };
/** What the mirrors show of the picture of what is behind: the middle, and the width. */
const MIRRORS: Record<string, [middle: number, width: number]> = {
  mirror: [0.5, 0.26],
  mirror_left: [0.72, 0.3],
  mirror_right: [0.28, 0.3],
};
/** Between two drawings of the map, in milliseconds. */
const MAP_PERIOD = 100;
/** The picture of what is behind. */
const REAR = { fieldOfView: 30, height: 432, width: 1536 };
/** Around the driver, in metres. */
const SHADOW_RANGE = 1.7;
/** Between the steering wheel and the front wheels. */
const STEERING_RATIO = 11;

/** What is drawn on a screen of the car during the race. */
type Display = {
  canvas: HTMLCanvasElement;
  /** What it shows now. */
  state?: number | string;
  texture: Texture;
};

/** What the driver of a car sees of it. It is drawn over the track. */
export class CabinView {
  private readonly cabin = new Group();
  private readonly camera = new PerspectiveCamera(60, 1, 0.03, 12);
  private readonly gear?: Display;
  private glance = 0;
  private isRearReady = false;
  private readonly map?: Display;
  /** From -1 when the motor brakes, to 1 at full power. */
  private power = 0;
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
  private speed = 0;
  private readonly speedScreen?: Display;
  private readonly sun = new DirectionalLight(
    new Color(SUN_COLOR).lerp(new Color('#ffffff'), 0.5),
    SUN_INTENSITY,
  );

  private constructor(
    private readonly eye: Vector3,
    private readonly dashboard: Dashboard,
    private readonly model: Object3D,
  ) {
    const { cabin, scene, sun } = this;

    for (const [name, [middle, width]] of Object.entries(MIRRORS)) {
      model.getObjectByName(name)?.traverse((object) => {
        if (object instanceof Mesh) {
          this.reflect(object as Mesh, middle, width);
        }
      });
    }
    this.gear = this.createDisplay('gear', GEAR_SCREEN);
    this.map = this.createDisplay('navigation', MAP_SCREEN);
    this.speedScreen = this.createDisplay('display', SPEED_SCREEN);
    cabin.matrixAutoUpdate = false;

    sun.castShadow = true;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.003;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, {
      bottom: -SHADOW_RANGE,
      far: 8,
      left: -SHADOW_RANGE,
      near: 0.5,
      right: SHADOW_RANGE,
      top: SHADOW_RANGE,
    });
    scene.add(cabin, sun, sun.target);
  }

  static async load(
    cabin: Cabin,
    { dashboard }: Racer,
    renderer: WebGLRenderer,
    track: Scene,
  ): Promise<CabinView> {
    const view = new CabinView(
      new Vector3(...cabin.eye),
      dashboard!,
      await loadCabin(cabin),
    );
    await view.prepare(renderer, track);

    return view;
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

  /** Puts everything where the chassis is, after a time in seconds. */
  update(
    { figures, motion, motor }: Contender,
    others: Contender[],
    chassis: Object3D,
    time: number,
  ): void {
    const { cabin, eye, gear, map, rearCamera, scene, speedScreen, sun } = this;
    const { dialTilt, steeringTilt } = this.dashboard;
    const speed = Math.abs(motion.speed);

    if (time > 0) {
      const gain = (motion.speed - this.speed) / time;
      this.power +=
        (getPower(motion.speed, gain, figures) - this.power) *
        (1 - Math.exp(-6 * time));
      this.speed = motion.speed;
    }
    chassis.updateWorldMatrix(true, false);
    cabin.matrix.copy(chassis.matrixWorld);
    cabin.updateMatrixWorld(true);

    // A camera looks at -z, which is the back of the car
    rearCamera.position.set(0, 1.1, -0.9).applyMatrix4(cabin.matrix);
    chassis.getWorldQuaternion(rearCamera.quaternion);
    // What is reflected turns with the car
    scene.environmentRotation.setFromRotationMatrix(cabin.matrix);
    sun.target.position.copy(eye).applyMatrix4(cabin.matrix);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIRECTION, 4);

    this.turn(
      'steering_wheel',
      steeringTilt,
      -STEERING_RATIO * getSteering(motion),
    );
    this.turn('speed_needle', dialTilt, -DIALS.speed * speed * 3.6);
    this.turn('engine_needle', dialTilt, -DIALS.engine * motor.speed);
    refresh(gear, motion.speed < -0.5 ? 'R' : String(motor.gear + 1), drawGear);
    refresh(map, Math.floor(performance.now() / MAP_PERIOD), (canvas) =>
      drawMap(
        canvas,
        motion,
        others.map((other) => other.motion),
        new Date().toTimeString().slice(0, 5),
      ),
    );
    const drive: Drive = {
      power: Math.round(20 * this.power) / 20,
      speed: Math.round(3.6 * speed),
    };
    refresh(speedScreen, JSON.stringify(drive), (canvas) =>
      drawSpeed(canvas, drive),
    );
  }

  /** Takes the place of the picture of a screen, if the car has it. */
  private createDisplay(name: string, size: Size): Display | undefined {
    const mesh = this.model
      .getObjectByName(name)
      ?.getObjectByProperty('isMesh', true) as Mesh | undefined;

    if (!mesh) {
      return undefined;
    }
    const canvas = Object.assign(document.createElement('canvas'), size);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    // As the pictures of the model
    texture.flipY = false;
    (mesh.material as MeshStandardMaterial).map = texture;

    return { canvas, texture };
  }

  /** The first picture would take too long with all that is done here. */
  private async prepare(renderer: WebGLRenderer, track: Scene): Promise<void> {
    const { cabin, camera, eye, model, rear, scene } = this;
    const head = new Mesh(
      new SphereGeometry(0.13),
      new MeshBasicMaterial({ color: '#8a7668' }),
    );
    const room = new Scene().add(
      model,
      head,
      createSky(new Vector3(), SKY_LIGHT),
    );
    head.position.copy(eye);

    // The mirrors and the reflections need their own shaders
    renderer.setRenderTarget(rear);
    const compiling = [room, track].map((seen) =>
      renderer.compileAsync(seen, camera),
    );
    renderer.setRenderTarget(null);
    await Promise.all(compiling);

    scene.environment = this.takeReflection(renderer, room);
    cabin.add(model);
    await renderer.compileAsync(scene, camera);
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

  /** What shines in the car: its own inside from above the steering wheel, with the driver, and the sky behind. */
  private takeReflection(renderer: WebGLRenderer, room: Scene): Texture {
    const wheel = this.model.getObjectByName('steering_wheel')!;
    const generator = new PMREMGenerator(renderer);

    wheel.visible = false;
    const { texture } = generator.fromScene(room, 0, 0.05, 2000, {
      position: new Vector3(...REFLECTION_PLACE).add(this.eye),
    });
    wheel.visible = true;
    generator.dispose();

    return texture;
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

/** Draws on a screen, once it has something else to show. */
function refresh<State extends number | string>(
  display: Display | undefined,
  state: State,
  draw: (canvas: HTMLCanvasElement, state: State) => void,
): void {
  if (display && display.state !== state) {
    display.state = state;
    draw(display.canvas, state);
    display.texture.needsUpdate = true;
  }
}
