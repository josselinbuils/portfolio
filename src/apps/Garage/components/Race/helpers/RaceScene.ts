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

import { type Contender, type Game } from '../engine/Game';
import { normaliseAngle } from '../engine/normaliseAngle';
import { type Racer } from '../racers';
import { createBarriers } from './createBarriers';
import { createGround } from './createGround';
import { createSky, HAZE, SUN_DIRECTION } from './createSky';
import { createStart } from './createStart';
import { createTrees } from './createTrees';
import { getHeight } from './getHeight';
import { RacerModel } from './RacerModel';

const ENVIRONMENT_INTENSITY = 0.85;
const EXPOSURE = 1.05;
const PIXEL_RATIO_MAX = 2;
/** Around the vehicle of the visitor, in metres. */
const SHADOW_RANGE = 55;
const SHADOW_SIZE = 2048;

/** Draws the track and the vehicles. */
export class RaceScene {
  private readonly camera = new PerspectiveCamera(60, 1, 0.3, 1600);
  private cameraHeading?: number;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly sun = new DirectionalLight('#ffdcae', 3.4);

  private constructor(
    container: HTMLElement,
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
    sky.onBeforeRender = () => sky.position.copy(camera.position);
    container.append(renderer.domElement);
  }

  static async open(
    container: HTMLElement,
    racers: Racer[],
  ): Promise<RaceScene> {
    const models = await Promise.all(
      racers.map((racer) => RacerModel.load(racer)),
    );
    return new RaceScene(container, models);
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /**
   * The time is the one since the last picture, in seconds. The camera is behind
   * the vehicle of the visitor, or around it when there is an angle.
   */
  draw(game: Game, time: number, angle?: number): void {
    const { contenders, player } = game;

    contenders.forEach((contender, index) =>
      this.models[index].update(contender, time),
    );
    if (angle === undefined) {
      this.follow(player, time);
    } else {
      this.lookAround(player, angle);
    }
    this.camera.updateProjectionMatrix();
    this.moveSun(player);
    this.renderer.render(this.scene, this.camera);
  }

  setSize({ height, width }: Size): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, PIXEL_RATIO_MAX));
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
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
