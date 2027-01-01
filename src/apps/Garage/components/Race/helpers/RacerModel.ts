import {
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MultiplyBlending,
  type Object3D,
  PlaneGeometry,
  TextureLoader,
  Vector3,
} from 'three';

import { loadModel } from '../../../utils/loadModel';
import { SHADE_SIZE } from '../../../vehicles';
import { type Motion } from '../engine/drive';
import { GRAVITY } from '../engine/figures';
import { type Contender } from '../engine/Game';
import { type Racer } from '../racers';
import { getHeight } from './getHeight';

/** Of the road above the fields, in metres. */
const ROAD_HEIGHT = 0.04;
/** Of the head of a rider: what it keeps of the lean, and how much it looks into the turns. */
const HEAD = { lean: 0.45, turn: 0.35 };
/** From the middle of the head of a rider, in metres. */
const EYES = new Vector3(0, 0.02, 0.09);
const MAX_LEAN = 0.85;
const MAX_STEERING = 0.5;

/** A vehicle on the track, with its rider when it is a motorbike. */
export class RacerModel {
  /** In the coordinates of the vehicle. */
  readonly chassis: Object3D;
  readonly group = new Group();
  /** Of the rider. */
  readonly head?: Object3D;
  /** Where the driver looks from, to the front, without leaning with the vehicle. */
  readonly seat = new Group();
  /** Leans in the turns. */
  readonly tilt = new Group();
  /** Of who drives, in the coordinates of the vehicle. */
  private readonly eye: Vector3;
  private lastSpeed = 0;
  private lean = 0;
  private nod = 0;
  /** Follows the ground. */
  private readonly slope = new Group();
  private readonly wheels: {
    isFront: boolean;
    node: Object3D;
    radius: number;
  }[];

  private constructor(
    private readonly racer: Racer,
    model: Object3D,
    shade: Mesh,
  ) {
    const nodes = [...model.children];

    this.chassis = nodes.find(({ name }) => name === 'body')!;
    this.head = nodes.find(({ name }) => name === 'head');
    this.wheels = nodes
      .filter(({ name }) => name.startsWith('wheel'))
      .map((node) => ({
        isFront: node.name.startsWith('wheel_front'),
        node,
        radius: node.position.y,
      }));
    this.tilt.add(model);

    model.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    this.group.rotation.order = 'YXZ';
    this.eye = this.head
      ? this.head.position.clone().add(EYES)
      : new Vector3(...racer.vehicle.cabin!.eye);
    this.seat.rotation.y = Math.PI;
    this.slope.add(this.tilt, this.seat, shade);
    this.group.add(this.slope);
  }

  static async load(racer: Racer): Promise<RacerModel> {
    const { modelUrl, vehicle } = racer;
    const [model, map] = await Promise.all([
      loadModel(modelUrl),
      new TextureLoader().loadAsync(vehicle.shadeUrl),
    ]);
    const shade = new Mesh(
      new PlaneGeometry(...SHADE_SIZE),
      new MeshBasicMaterial({
        blending: MultiplyBlending,
        depthWrite: false,
        fog: false,
        map,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
        premultipliedAlpha: true,
        toneMapped: false,
        transparent: true,
      }),
    );
    shade.position.y = 0.02;
    shade.rotation.x = -Math.PI / 2;

    return new RacerModel(racer, model, shade);
  }

  /** Puts it where a contender is, after a time in seconds. */
  update({ motion }: Contender, time: number): void {
    const { heading, speed, turnRate, x, z } = motion;
    const { group, head, racer, slope } = this;
    const { length, width } = racer.figures;
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    const getSlope = (towardsX: number, towardsZ: number, size: number) =>
      (getHeight(x + (towardsX * size) / 2, z + (towardsZ * size) / 2) -
        getHeight(x - (towardsX * size) / 2, z - (towardsZ * size) / 2)) /
      size;
    const ease = 1 - Math.exp(-9 * time);
    const push = (speed * turnRate) / GRAVITY;
    const acceleration = time > 0 ? (speed - this.lastSpeed) / time : 0;

    group.position.set(x, getHeight(x, z) + ROAD_HEIGHT, z);
    group.rotation.y = heading;
    slope.rotation.x = -Math.atan(getSlope(forwardX, forwardZ, length));
    slope.rotation.z = Math.atan(getSlope(forwardZ, -forwardX, width));

    this.lastSpeed = speed;
    this.nod +=
      (MathUtils.clamp(-acceleration, -9, 9) * 0.0035 - this.nod) * ease;

    if (head) {
      this.lean +=
        (MathUtils.clamp(Math.atan(push), -MAX_LEAN, MAX_LEAN) - this.lean) *
        ease;
      this.tilt.rotation.z = this.lean;
      head.rotation.set(0, -HEAD.turn * this.lean, (HEAD.lean - 1) * this.lean);
    } else {
      // The wheels stay on the ground
      this.lean += (-0.045 * push - this.lean) * ease;
      this.chassis.rotation.z = this.lean;
      this.chassis.rotation.x = this.nod;
    }
    this.seat.position.copy(this.eye).applyEuler(this.tilt.rotation);

    const steering = getSteering(motion);

    for (const { isFront, node, radius } of this.wheels) {
      node.children[0].rotation.x += (speed * time) / radius;

      if (isFront && !head) {
        node.rotation.y = -steering;
      }
    }
  }
}

/** Of the front wheels to the right, in radians. */
export function getSteering({ speed, steer, turnRate }: Motion): number {
  return MathUtils.clamp(
    Math.abs(speed) > 1 ? (2.6 * turnRate) / speed : steer * MAX_STEERING,
    -MAX_STEERING,
    MAX_STEERING,
  );
}
