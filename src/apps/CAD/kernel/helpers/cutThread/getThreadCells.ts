import { type Point2 } from '../../../types/Feature';

/** Value that changes regularly with the angle and with the height. */
export type Slope = { angle: number; constant: number; height: number };

/** Part of the surface of a thread, once it is unrolled: angles, then heights. */
export type ThreadCell = { corners: Point2[]; radius: Slope };

export type ThreadShape = {
  /** Of the groove of a screw, or of the ridge of a nut. */
  depth: number;
  height: number;
  isInside: boolean;
  /** Undefined when the thread goes from an end to the other one. */
  length?: number;
  pitch: number;
  /** Of what the groove is made in, or of what the ridge is on. */
  radius: number;
  /** Of the groove or of the ridge, where it is the largest. */
  width: number;
};

export const TURN = 2 * Math.PI;
/** Angle along which a thread that stops before the end fades out. */
const FADE_ANGLE = Math.PI;
const TOLERANCE = 1e-7;
const ZERO: Slope = { angle: 0, constant: 0, height: 0 };
const HEIGHT: Slope = { ...ZERO, height: 1 };

export function evaluate(
  { angle, constant, height }: Slope,
  [x, y]: Point2,
): number {
  return constant + angle * x + height * y;
}

/**
 * The groove of a screw and the ridge of its nut have the same shape: a bump
 * whose sides are at 45 degrees, that turns around the axis. All that bounds it is
 * straight once unrolled, the chamfers too, so each part is a convex polygon.
 */
export function getThreadCells({
  depth,
  height,
  isInside,
  length,
  pitch,
  radius,
  width,
}: ThreadShape): ThreadCell[] {
  const isWhole = length === undefined;
  const end = (TURN * (isWhole ? height + pitch : length - width / 2)) / pitch;
  const top: Slope = { ...ZERO, constant: depth };
  const middle: Slope = { ...ZERO, angle: pitch / TURN };
  const below = combine(HEIGHT, 1, middle, -1, width / 2);
  const above = combine(HEIGHT, -1, middle, 1, width / 2);
  const fade: Slope = {
    ...ZERO,
    angle: -depth / FADE_ANGLE,
    constant: (depth * end) / FADE_ANGLE,
  };
  const limit = isWhole ? top : fade;
  const createBox = (from: number, to: number): Point2[] => [
    [from, 0],
    [to, 0],
    [to, height],
    [from, height],
  ];
  const turns = createBox(-TURN, end);
  const parts: { bounds: [Slope, Slope][]; bump: Slope; corners: Point2[] }[] =
    [
      ...[below, above].map((bump) => ({
        bounds: [
          [bump, ZERO],
          [top, bump],
          [limit, bump],
        ] satisfies [Slope, Slope][],
        bump,
        corners: turns,
      })),
      {
        bounds: [
          [below, top],
          [above, top],
          [limit, top],
        ],
        bump: top,
        corners: turns,
      },
      // Between two turns
      {
        bounds: [
          [ZERO, above],
          [combine(above, 1, ZERO, 0, pitch - width), ZERO],
        ],
        bump: ZERO,
        corners: createBox(-TURN, end - TURN),
      },
      ...(isWhole
        ? []
        : [
            {
              bounds: [
                [below, fade],
                [above, fade],
                [top, fade],
              ] satisfies [Slope, Slope][],
              bump: fade,
              corners: turns,
            },
            // After the last turn
            {
              bounds: [[ZERO, above]] satisfies [Slope, Slope][],
              bump: ZERO,
              corners: createBox(end - TURN, end),
            },
          ]),
    ];
  // The one of a screw ends under the groove, and the one of a nut above the ridge
  const start = combine(
    HEIGHT,
    isInside ? 1 : -1,
    ZERO,
    0,
    isInside ? 0 : depth + (pitch - width) / 2,
  );
  const chamfers = [
    start,
    ...(isWhole
      ? [
          {
            ...ZERO,
            constant: start.constant + start.height * height,
            height: -start.height,
          },
        ]
      : []),
  ];
  const order = (a: Slope, b: Slope): [Slope, Slope] =>
    isInside ? [b, a] : [a, b];

  return parts
    .map(({ bounds, corners, ...part }) => ({
      ...part,
      corners: bounds.reduce(clip, corners),
    }))
    .flatMap(({ bump, corners }) => [
      {
        bump,
        corners: chamfers
          .map((chamfer) => order(bump, chamfer))
          .reduce(clip, corners),
      },
      ...chamfers.map((chamfer) => ({
        bump: chamfer,
        corners: clip(corners, order(chamfer, bump)),
      })),
    ])
    .flatMap(({ bump, corners }) =>
      splitTurns(corners).map((part) => ({
        corners: part,
        radius: combine(ZERO, 0, bump, -1, radius),
      })),
    );
}

/** Keeps what is where the first value is above the second one. */
function clip(corners: Point2[], [high, low]: [Slope, Slope]): Point2[] {
  const gap = combine(high, 1, low, -1);
  const kept = corners.flatMap((corner, index) => {
    const next = corners[(index + 1) % corners.length];
    const [from, to] = [evaluate(gap, corner), evaluate(gap, next)];
    const ratio = from / (from - to);
    const crossing: Point2[] =
      (from > TOLERANCE && to < -TOLERANCE) ||
      (from < -TOLERANCE && to > TOLERANCE)
        ? [
            [
              corner[0] + ratio * (next[0] - corner[0]),
              corner[1] + ratio * (next[1] - corner[1]),
            ],
          ]
        : [];

    return [...(from >= -TOLERANCE ? [corner] : []), ...crossing];
  });
  return kept.filter((corner, index) => !isSame(corner, kept.at(index - 1)!));
}

function combine(
  a: Slope,
  aFactor: number,
  b: Slope,
  bFactor: number,
  constant = 0,
): Slope {
  return {
    angle: aFactor * a.angle + bFactor * b.angle,
    constant: aFactor * a.constant + bFactor * b.constant + constant,
    height: aFactor * a.height + bFactor * b.height,
  };
}

function getArea(corners: Point2[]): number {
  return Math.abs(
    corners.reduce((sum, [x, y], index) => {
      const [nextX, nextY] = corners[(index + 1) % corners.length];
      return sum + (x * nextY - y * nextX) / 2;
    }, 0),
  );
}

function isSame(a: Point2, b: Point2): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < TOLERANCE;
}

/** The kernel cannot cut the faces that go around many times. */
function splitTurns(corners: Point2[]): Point2[][] {
  const turns = corners.map(([angle]) => angle / TURN);
  const first = Math.floor(Math.min(...turns));
  const getAngle = (from: number): Slope => ({
    ...ZERO,
    angle: 1,
    constant: -from * TURN,
  });

  return Array.from(
    { length: Math.ceil(Math.max(...turns)) - first },
    (_, index) =>
      clip(clip(corners, [getAngle(first + index), ZERO]), [
        ZERO,
        getAngle(first + index + 1),
      ]),
  ).filter((part) => getArea(part) > TOLERANCE);
}
