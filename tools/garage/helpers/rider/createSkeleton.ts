import { Vector3 } from 'three';

import { type Point } from './fields';

/** The left side of a rider, in metres: to the left, up and to the front. */
export type Posture = {
  /** The middle of the top of the peg. */
  foot: Point;
  /** How much lower the toes are, in radians. */
  footPitch: number;
  /** The middle of the grip, and where it goes to. */
  grip: Point;
  gripAxis: Point;
  hip: Point;
  /** Of the back to the front, in radians. */
  lean: number;
};

/** The joints of the left side of somebody of 1.78 m. */
export type Skeleton = ReturnType<typeof createSkeleton>;

const SIZES = {
  arm: 0.3,
  back: 0.5,
  forearm: 0.265,
  shank: 0.437,
  shoulder: 0.185,
  thigh: 0.437,
};
/** From the peg, without any pitch. */
const ANKLE = new Vector3(0, 0.11, -0.08);
const X = new Vector3(1, 0, 0);

/** Where the joint between two bones is, on the side that it looks at. */
export function bend(
  start: Vector3,
  end: Vector3,
  startLength: number,
  endLength: number,
  towards: Vector3,
): Vector3 {
  const distance = Math.min(
    start.distanceTo(end),
    0.999 * (startLength + endLength),
  );
  const direction = end.clone().sub(start).normalize();
  const along =
    (startLength ** 2 - endLength ** 2 + distance ** 2) / (2 * distance);
  const away = towards
    .clone()
    .addScaledVector(direction, -towards.dot(direction))
    .normalize();

  return start
    .clone()
    .addScaledVector(direction, along)
    .addScaledVector(away, Math.sqrt(startLength ** 2 - along ** 2));
}

export function createSkeleton({
  foot,
  footPitch,
  grip,
  gripAxis,
  hip,
  lean,
}: Posture) {
  const hipJoint = new Vector3(...hip);
  const pelvis = new Vector3(0, hip[1], hip[2]);
  const spine = new Vector3(0, Math.cos(lean), Math.sin(lean));
  const chest = pelvis.clone().addScaledVector(spine, SIZES.back);
  const shoulder = chest.clone().setX(SIZES.shoulder);
  const ankle = ANKLE.clone()
    .applyAxisAngle(X, footPitch)
    .add(new Vector3(...foot));
  const hand = createHandFrame(grip, gripAxis);
  const wrist = hand(-0.004, -0.072, 0.03);

  return {
    ankle,
    chest,
    elbow: bend(
      shoulder,
      wrist,
      SIZES.arm,
      SIZES.forearm,
      new Vector3(0.6, -0.8, -0.1),
    ),
    foot: new Vector3(...foot),
    footPitch,
    hand,
    head: chest.clone().add(new Vector3(0, 0.225, 0.085)),
    hip: hipJoint,
    knee: bend(
      hipJoint,
      ankle,
      SIZES.thigh,
      SIZES.shank,
      new Vector3(0.14, 0.1, 1),
    ),
    neck: chest.clone().add(new Vector3(0, 0.075, 0.012)),
    pelvis,
    shoulder,
    spine,
    wrist,
  };
}

/** Places around a grip: to its end, to the front and up. */
function createHandFrame(grip: Point, gripAxis: Point) {
  const outwards = new Vector3(...gripAxis).normalize();
  const forwards = outwards
    .clone()
    .cross(new Vector3(0, 1, 0))
    .normalize();
  const upwards = forwards.clone().cross(outwards);

  return (out: number, front: number, up: number) =>
    new Vector3(...grip)
      .addScaledVector(outwards, out)
      .addScaledVector(forwards, front)
      .addScaledVector(upwards, up);
}
