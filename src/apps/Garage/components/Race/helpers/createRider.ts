import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

import { type Posture } from '../racers';

const UP = new Vector3(0, 1, 0);

/** Somebody in leathers, the hands on the grips. */
export function createRider({
  foot,
  hand,
  helmetColor,
  hip,
  jacketColor,
}: Posture): Group {
  const rider = new Group();
  const leather = new MeshStandardMaterial({
    color: '#1d1c1e',
    roughness: 0.55,
  });
  const jacket = new MeshStandardMaterial({
    color: jacketColor,
    roughness: 0.6,
  });
  const shell = new MeshPhysicalMaterial({
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    color: helmetColor,
    roughness: 0.35,
  });
  const visor = new MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.06 });

  const addLimb = (
    start: Vector3,
    end: Vector3,
    radius: number,
    material: MeshStandardMaterial,
  ) => {
    const limb = new Mesh(
      new CapsuleGeometry(radius, start.distanceTo(end), 6, 14),
      material,
    );
    limb.position.lerpVectors(start, end, 0.5);
    limb.quaternion.setFromUnitVectors(UP, end.clone().sub(start).normalize());
    rider.add(limb);
    return limb;
  };
  const [, hipHeight, hipDepth] = hip;
  const shoulderDepth = Math.min(hand[2] - 0.42, hipDepth + 0.3);
  const shoulderHeight =
    hipHeight + Math.sqrt(0.5 ** 2 - (shoulderDepth - hipDepth) ** 2);

  const torso = addLimb(
    new Vector3(0, hipHeight + 0.06, hipDepth),
    new Vector3(0, shoulderHeight - 0.08, shoulderDepth - 0.02),
    0.15,
    jacket,
  );
  torso.scale.x = 1.18;
  // The shoulders, then the neck
  addLimb(
    new Vector3(-0.15, shoulderHeight - 0.02, shoulderDepth),
    new Vector3(0.15, shoulderHeight - 0.02, shoulderDepth),
    0.085,
    jacket,
  );
  addLimb(
    new Vector3(0, shoulderHeight, shoulderDepth),
    new Vector3(0, shoulderHeight + 0.14, shoulderDepth + 0.06),
    0.062,
    leather,
  );

  for (const side of [-1, 1]) {
    const place = ([x, y, z]: number[]) => new Vector3(side * x, y, z);
    const hipAt = place(hip);
    const footAt = place(foot);
    const shoulderAt = place([0.2, shoulderHeight, shoulderDepth]);
    const handAt = place(hand);
    const kneeAt = new Vector3().lerpVectors(hipAt, footAt, 0.48);
    const elbowAt = new Vector3().lerpVectors(shoulderAt, handAt, 0.5);

    kneeAt.x = side * 0.22;
    kneeAt.z += Math.sqrt(
      Math.max(0.45 ** 2 - (hipAt.distanceTo(footAt) / 2) ** 2, 0.01),
    );
    elbowAt.x += side * 0.1;
    elbowAt.y -= 0.08;

    addLimb(hipAt, kneeAt, 0.085, leather);
    addLimb(kneeAt, footAt.clone().setY(foot[1] + 0.06), 0.062, leather);
    addLimb(
      footAt.clone().add(new Vector3(0, 0.03, -0.1)),
      footAt.clone().add(new Vector3(0, 0, 0.12)),
      0.045,
      leather,
    );
    addLimb(shoulderAt, elbowAt, 0.058, jacket);
    addLimb(elbowAt, handAt, 0.045, jacket);
    addLimb(
      handAt,
      handAt.clone().setX(side * (hand[0] + 0.05)),
      0.048,
      leather,
    );
  }
  const head = new Mesh(new SphereGeometry(0.14, 28, 20), shell);
  const face = new Mesh(
    new SphereGeometry(0.142, 28, 12, 0.35, 2.45, 1.15, 0.62),
    visor,
  );
  head.position.set(0, shoulderHeight + 0.24, shoulderDepth + 0.1);
  head.scale.set(0.92, 1.04, 1.1);
  head.add(face);
  rider.add(head);

  return rider;
}
