import {
  DirectionalLight,
  Fog,
  MathUtils,
  NeutralToneMapping,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';

import { type Size } from '@/platform/interfaces/Size';

import { type Vehicle } from '../../../vehicles';
import { type Contender, type Game } from '../engine/Game';
import { normaliseAngle } from '../engine/normaliseAngle';
import { type Point } from '../engine/Track';
import { type Racer } from '../racers';
import { CabinView } from './CabinView';
import { createBarriers } from './createBarriers';
import { createGround } from './createGround';
import {
  createSky,
  HAZE,
  SUN_COLOR,
  SUN_DIRECTION,
  SUN_INTENSITY,
} from './createSky';
import { createStart } from './createStart';
import { createTrees } from './createTrees';
import { getHeight } from './getHeight';
import { RacerModel } from './RacerModel';
import { type RaceView } from './RaceSession';
import { VrView } from './VrView';

const ENVIRONMENT_INTENSITY = 0.85;
const EXPOSURE = 1.05;
const PIXEL_RATIO_MAX = 2;
/** Around the vehicle of the visitor, in metres. */
const SHADOW_RANGE = 55;
const SHADOW_SIZE = 2048;

/** An angle around the vehicle of the visitor, in radians, or a place to drive from. */
export type Viewpoint = 'behind' | 'inside' | number;

/** Draws the track and the vehicles. */
export class RaceScene {
  /** The one of the visitor. */
  private cabin?: CabinView;
  private cabinLoad?: Promise<CabinView>;
  private readonly camera = new PerspectiveCamera(60, 1, 0.3, 1600);
  private cameraHeading?: number;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private size: Size = { height: 1, width: 1 };
  private readonly sun = new DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  private vr?: VrView;

  private constructor(
    container: HTMLElement,
    private readonly racers: Racer[],
    private readonly models: RacerModel[],
  ) {
    const { camera, scene, sun } = this;
    const renderer = new WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const sky = createSky();
    const skyScene = new Scene();

    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    renderer.shadowMap.enabled = true;
    this.renderer = renderer;

    skyScene.add(sky);
    const environment = new PMREMGenerator(renderer);
    scene.environment = environment.fromScene(skyScene, 0, 1, 2000).texture;
    scene.environmentIntensity = ENVIRONMENT_INTENSITY;
    environment.dispose();

    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(SHADOW_SIZE);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, {
      bottom: -SHADOW_RANGE,
      far: 260,
      left: -SHADOW_RANGE,
      near: 1,
      right: SHADOW_RANGE,
      top: SHADOW_RANGE,
    });
    scene.fog = new Fog(HAZE, 90, 950);
    scene.add(
      sky,
      sun,
      sun.target,
      createGround(),
      createBarriers(),
      createTrees(),
      createStart(),
      ...models.map(({ group }) => group),
    );
    sky.onBeforeRender = () =>
      sky.position.setFromMatrixPosition(camera.matrixWorld);
    container.append(renderer.domElement);
  }

  static async open(
    container: HTMLElement,
    racers: Racer[],
  ): Promise<RaceScene> {
    const models = await Promise.all(
      racers.map((racer) => RacerModel.load(racer)),
    );
    return new RaceScene(container, racers, models);
  }

  centerVr(): void {
    this.vr?.center();
  }

  dispose(): void {
    this.cabin?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** The time is the one since the last picture, in seconds. */
  draw(game: Game, time: number, viewpoint: Viewpoint = 'behind'): void {
    const { camera, models, renderer, scene, vr } = this;
    const { contenders, player } = game;
    const model = models[contenders.indexOf(player)];
    const cabin = viewpoint === 'inside' ? this.cabin : undefined;

    contenders.forEach((contender, index) =>
      models[index].update(contender, time),
    );
    model.tilt.visible = !cabin;

    if (model.head) {
      model.head.visible = !vr;
    }
    cabin?.update(
      player,
      contenders.filter((contender) => contender !== player),
      model.chassis,
      time,
    );

    if (vr) {
      vr.prepare();
    } else if (cabin) {
      cabin.look(player, camera, time);
      this.cameraHeading = undefined;
    } else if (typeof viewpoint === 'number') {
      this.lookAround(player, viewpoint);
    } else {
      this.follow(player, time);
    }
    camera.updateProjectionMatrix();
    this.moveSun(player);

    if (cabin) {
      cabin.render(renderer, scene, camera);
    } else {
      renderer.render(scene, camera);
    }
    vr?.render();
  }

  /** Until the end of the session, the vehicle is seen from its seat. */
  async enterVr(session: XRSession, vehicle: Vehicle): Promise<void> {
    const { camera, models, renderer } = this;
    const { xr } = renderer;
    const index = this.racers.findIndex((racer) => racer.vehicle === vehicle);

    xr.enabled = true;
    xr.setReferenceSpaceType('local');
    await xr.setSession(session);
    this.vr = new VrView(renderer, camera, models[index].seat, vehicle);

    session.addEventListener('end', () => {
      this.vr?.dispose();
      this.vr = undefined;
      this.setSize(this.size);
    });
  }

  /** For the views from inside, which are from behind until then. */
  async loadCabin(vehicle: Vehicle): Promise<void> {
    const racer = this.racers.find((other) => other.vehicle === vehicle);

    if (racer && vehicle.cabin) {
      this.cabinLoad ??= CabinView.load(
        vehicle.cabin,
        racer,
        this.renderer,
        this.scene,
      );
      this.cabinLoad.catch(() => (this.cabinLoad = undefined));
      this.cabin = await this.cabinLoad;
    }
  }

  /** Where a point of the ground is seen: to the right, upwards and backwards, in metres. */
  locate({ x, z }: Point): Vector3 {
    return new Vector3(x, getHeight(x, z), z).applyMatrix4(
      this.camera.matrixWorldInverse,
    );
  }

  /** Calls it for each picture, of the screen or of the headset. */
  setDrawFrame(drawFrame: ((now: number) => void) | null): void {
    // The headset goes on with the same one
    if (!this.vr || !drawFrame) {
      this.renderer.setAnimationLoop(drawFrame);
    }
  }

  setSize(size: Size): void {
    const { height, width } = size;
    this.size = size;

    if (this.vr) {
      return;
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, PIXEL_RATIO_MAX));
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Without a view until the start. */
  showInVr(view?: RaceView): void {
    this.vr?.show(view);
  }

  /** From behind, further away as it goes faster. */
  private follow({ figures, motion }: Contender, time: number): void {
    const { camera } = this;
    const { heading, speed, x, z } = motion;
    const last = this.cameraHeading ?? heading;
    const turn = normaliseAngle(heading - last);
    const cameraHeading = last + turn * (1 - Math.exp(-5.5 * time));
    const rush = MathUtils.clamp(speed / 45, 0, 1);
    /** On the screens that are higher than wide, to see the sides of the road. */
    const stepBack = camera.aspect < 1 ? 1.35 : 1;
    const distance = (3.1 + figures.length * 0.62 + 0.9 * rush) * stepBack;
    const height = (1.25 + figures.length * 0.2) * stepBack;
    const cameraX = x - Math.sin(cameraHeading) * distance;
    const cameraZ = z - Math.cos(cameraHeading) * distance;
    const ground = getHeight(x, z);

    camera.position.set(
      cameraX,
      Math.max(getHeight(cameraX, cameraZ), ground - 0.5) + height,
      cameraZ,
    );
    camera.lookAt(
      x + Math.sin(cameraHeading) * 6,
      ground + 0.75,
      z + Math.cos(cameraHeading) * 6,
    );
    camera.fov = (56 + 16 * rush) * (camera.aspect < 1 ? 1.2 : 1);
    this.cameraHeading = cameraHeading;
  }

  private lookAround({ figures, motion }: Contender, angle: number): void {
    const { camera } = this;
    const { heading, x, z } = motion;
    const distance = 2.2 + figures.length * 0.95;
    const turn = heading + Math.PI + angle;
    const ground = getHeight(x, z);

    camera.fov = camera.aspect < 1 ? 62 : 45;
    camera.position.set(
      x + distance * Math.sin(turn),
      ground + 1.5,
      z + distance * Math.cos(turn),
    );
    camera.lookAt(x, ground + 0.6, z);
    this.cameraHeading = undefined;
  }

  private moveSun({ motion }: Contender): void {
    const { sun } = this;
    // A bit in front, where the visitor looks
    const center = new Vector3(
      motion.x + Math.sin(motion.heading) * SHADOW_RANGE * 0.55,
      getHeight(motion.x, motion.z),
      motion.z + Math.cos(motion.heading) * SHADOW_RANGE * 0.55,
    );
    const texel = (2 * SHADOW_RANGE) / SHADOW_SIZE;

    // By whole texels, otherwise the edges of the shadows would shiver
    LIGHT_SPACE.worldToLocal(center);
    center.set(
      Math.round(center.x / texel) * texel,
      Math.round(center.y / texel) * texel,
      center.z,
    );
    LIGHT_SPACE.localToWorld(center);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(SUN_DIRECTION, 130);
  }
}

/** Its axes are the ones of the pictures of the shadows. */
const LIGHT_SPACE = new Object3D();
LIGHT_SPACE.lookAt(SUN_DIRECTION);
LIGHT_SPACE.updateMatrixWorld();
