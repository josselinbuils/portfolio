import { Vector3 } from 'three';

import { type Cloth } from './Cloth';
import { createBoots } from './createBoots';
import { createGloves } from './createGloves';
import { createJacket } from './createJacket';
import { createRoadHelmet } from './createRoadHelmet';
import { createSkeleton, type Skeleton } from './createSkeleton';
import { createTrailHelmet } from './createTrailHelmet';
import { createTrousers } from './createTrousers';
import { createBand, type Field, getNoise, mirror } from './fields';

export type Rider = {
  clothes: Cloth[];
  /** Around the middle of the head. */
  helmet: Cloth[];
  skeleton: Skeleton;
};

const BLACK = '#19181a';
const CREAM = '#ddd6c6';

/** By motorbike. */
export const RIDERS: Partial<Record<string, () => Rider>> = {
  triumph: createRoadRider,
  yamaha: createTrailRider,
};

function atCollar(neck: Vector3): Field {
  return createBand(neck, new Vector3(0, 1, 0.1), -0.02, 0.1);
}

/** What is close to a line. */
function createReach(start: Vector3, end: Vector3, range: number): Field {
  const line = end.clone().sub(start);
  const length = Math.max(line.lengthSq(), 1e-6);

  return (x, y, z) => {
    const ratio = Math.min(
      Math.max(
        ((x - start.x) * line.x +
          (y - start.y) * line.y +
          (z - start.z) * line.z) /
          length,
        0,
      ),
      1,
    );
    return (
      Math.hypot(
        x - start.x - ratio * line.x,
        y - start.y - ratio * line.y,
        z - start.z - ratio * line.z,
      ) - range
    );
  };
}

/** In leathers, as on the roads of today. */
function createRoadRider(): Rider {
  const skeleton = createSkeleton({
    foot: [0.208, 0.367, -0.269],
    footPitch: 0.34,
    grip: [0.299, 1.011, 0.346],
    gripAxis: [0.911, -0.016, -0.411],
    hip: [0.09, 0.945, -0.405],
    lean: 0.62,
  });
  const { elbow, neck, pelvis, shoulder, spine, wrist } = skeleton;
  const arm = createReach(shoulder, elbow, 0.1);
  const forearm = createReach(elbow, wrist, 0.1);
  const onArm = (start: number, end: number): Field => {
    const band = createBand(shoulder, elbow.clone().sub(shoulder), start, end);
    return mirror((x, y, z) => Math.max(band(x, y, z), arm(x, y, z)));
  };
  /** Of the back and of the chest, between the sides. */
  const middle = mirror((x, y, z) => {
    const height = (y - pelvis.y) * spine.y + (z - pelvis.z) * spine.z;
    const ratio = Math.min(Math.max((height - 0.12) / 0.3, 0), 1);

    return Math.max(
      0.108 + 0.085 * ratio * ratio - x,
      -0.015 - Math.min(arm(x, y, z), forearm(x, y, z)),
      height - 0.44,
    );
  });
  const atWrist = mirror(
    createBand(wrist, elbow.clone().sub(wrist), -0.05, 0.045),
  );

  return {
    clothes: [
      {
        ...createJacket(skeleton, {
          collar: 0.03,
          hem: 0.05,
          loose: 0.007,
          sleeve: 0.005,
          waist: 0.004,
        }),
        color: '#7d1218',
        material: 'body',
        patches: [
          { color: CREAM, field: (...at) => middle(...at) - 0.005 },
          { color: BLACK, field: middle },
          { color: BLACK, field: onArm(-0.03, 0.085), height: 0.004 },
          { color: CREAM, field: onArm(0.092, 0.107) },
          { color: CREAM, field: onArm(0.119, 0.134) },
          { color: BLACK, field: createBand(pelvis, spine, -0.1, 0) },
          { color: BLACK, field: atWrist, height: 0.002 },
          { color: BLACK, field: atCollar(neck) },
          {
            color: '#8d8f92',
            field: (x, _, z) => Math.max(Math.abs(x) - 0.003, neck.z - z),
          },
        ],
      },
      {
        ...createTrousers(skeleton, {
          hem: 0.02,
          loose: 0.007,
          opening: 0.062,
        }),
        color: '#34373e',
        material: 'matte',
      },
      {
        color: '#1b191a',
        material: 'body',
        ...dressFeet(skeleton, 0.12, '#0d0d0e'),
      },
      { ...createGloves(skeleton, 0.05), color: BLACK, material: 'body' },
    ],
    helmet: createRoadHelmet({
      shell: '#e9e4d6',
      stripe: '#7d1218',
      trim: '#141416',
    }),
    skeleton,
  };
}

/** In waxed cotton and jeans, as on the trails of the 1980s. */
function createTrailRider(): Rider {
  const skeleton = createSkeleton({
    foot: [0.168, 0.298, -0.267],
    footPitch: 0.18,
    grip: [0.367, 1.151, 0.149],
    gripAxis: [0.922, -0.011, -0.386],
    hip: [0.09, 0.945, -0.4],
    lean: 0.25,
  });
  const { ankle, elbow, knee, neck, pelvis, shoulder, spine } = skeleton;
  const darkLeather = '#33261c';
  const back = createBand(pelvis, spine, 0.415, 1);
  const shoulders = createBand(shoulder, elbow.clone().sub(shoulder), -1, 0.05);
  const yoke = mirror((...at) => Math.max(back(...at), shoulders(...at)));
  const atElbow = mirror(createReach(elbow, elbow, 0.078));
  const shank = knee.clone().sub(ankle);
  const strap = (height: number) => ({
    color: darkLeather,
    field: mirror(createBand(ankle, shank, height, height + 0.018)),
    height: 0.003,
  });
  const boots = dressFeet(skeleton, 0.25, '#15110e');

  return {
    clothes: [
      {
        ...createJacket(skeleton, {
          collar: 0.035,
          hem: 0.1,
          loose: 0.011,
          sleeve: 0.03,
          waist: 0.014,
        }),
        color: '#504832',
        material: 'matte',
        patches: [
          {
            color: '#40392a',
            field: yoke,
            height: 0.003,
          },
          { color: '#40392a', field: atElbow, height: 0.003 },
          {
            color: darkLeather,
            field: createBand(pelvis, spine, 0.068, 0.108),
            height: 0.005,
          },
          { color: '#2f261d', field: atCollar(neck) },
        ],
        wear: (x, y, z) => 1 + 0.14 * getNoise(x * 16, y * 16, z * 16),
      },
      {
        ...createTrousers(skeleton, { hem: 0.2, loose: 0.01, opening: 0.05 }),
        color: '#333f50',
        material: 'matte',
        // The knees are worn
        wear: mirror((x, y, z) => {
          const distance = Math.hypot(x - knee.x, y - knee.y, z - knee.z);
          return 1 + 0.9 * Math.exp(-((distance / 0.15) ** 2));
        }),
      },
      {
        ...boots,
        color: '#4b3222',
        material: 'body',
        patches: [strap(0.06), strap(0.13), strap(0.2), ...boots.patches],
      },
      { ...createGloves(skeleton, 0.085), color: '#4a3526', material: 'body' },
    ],
    helmet: createTrailHelmet({
      shell: '#a3161c',
      stripe: '#e4dfd2',
      trim: '#161516',
    }),
    skeleton,
  };
}

function dressFeet(skeleton: Skeleton, shaft: number, soleColor: string) {
  const { box, field, sole } = createBoots(skeleton, shaft);
  return { box, field, patches: [{ color: soleColor, field: sole }] };
}
