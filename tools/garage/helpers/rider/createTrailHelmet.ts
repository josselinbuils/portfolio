import { type Cloth } from './Cloth';
import { HELMET_BOX, type HelmetColors } from './createRoadHelmet';
import {
  createBox,
  createEllipsoid,
  createLoft,
  type Field,
  intersect,
  mirror,
  place,
  unite,
} from './fields';

/** One of the 1980s, with its peak and goggles. */
export function createTrailHelmet({
  shell,
  stripe,
  trim,
}: HelmetColors): Cloth[] {
  const skull = createEllipsoid([0, 0.02, -0.014], [0.124, 0.13, 0.148]);
  const cheeks = createLoft([
    { at: [0, -0.1, 0.004], front: 0.1, side: 0.1 },
    { at: [0, -0.04, 0], back: 0.125, front: 0.115, side: 0.117 },
  ]);
  const chin = createLoft([
    { at: [0.1, -0.07, 0.03], front: 0.036, side: 0.02 },
    { at: [0.078, -0.082, 0.12], front: 0.033, side: 0.02 },
    { at: [0.032, -0.088, 0.17], front: 0.031, side: 0.018 },
    { at: [-0.01, -0.089, 0.178], front: 0.031, side: 0.018 },
  ]);
  const face = createEllipsoid([0, -0.02, 0.1], [0.1, 0.066, 0.09]);
  const neckHole = createEllipsoid([0, -0.15, -0.005], [0.09, 0.07, 0.1]);
  const surface: Field = (x, y, z) => {
    const dome = intersect(
      unite(skull(x, y, z), cheeks(x, y, z), 0.05),
      -face(x, y, z),
      0.012,
    );
    return intersect(
      intersect(unite(dome, chin(Math.abs(x), y, z), 0.022), -0.118 - y, 0.014),
      -neckHole(x, y, z),
      0.008,
    );
  };
  const peak = place(
    (x, y, z) => {
      const width = Math.abs(x) - 0.098 + 0.2 * Math.max(z, 0);
      const length = Math.abs(z - 0.035) - 0.095;

      return (
        0.85 *
        intersect(
          intersect(Math.abs(y + 2.6 * x * x) - 0.0045, width, 0.004),
          length,
          0.03,
        )
      );
    },
    [0, 0.112, 0.115],
    [0.16, 0, 0],
  );
  const screws = mirror(
    createEllipsoid([0.105, 0.078, 0.045], [0.012, 0.01, 0.01]),
  );
  const mask = createEllipsoid([0, -0.004, 0.02], [0.113, 0.1, 0.13]);
  /** Of the goggles, with a hole for the nose. */
  const getOutline = (x: number, y: number) =>
    intersect(
      Math.hypot(Math.max(Math.abs(x) - 0.052, 0), y + 0.006) - 0.041,
      0.02 * Math.exp(-((x / 0.022) ** 2)) - y - 0.046,
      0.01,
    );

  return [
    {
      box: HELMET_BOX,
      color: shell,
      field: surface,
      material: 'paint',
      patches: [
        {
          color: stripe,
          field: (_, y, z) =>
            Math.max(Math.abs(y - 0.03 - 0.25 * z) - 0.026, z - 0.09),
        },
        { color: trim, field: (_, y) => y + 0.108 },
        {
          color: trim,
          field: mirror(
            createBox([0.03, -0.088, 0.18], [0.02, 0.006, 0.04], 0.005),
          ),
          height: -0.005,
        },
      ],
    },
    {
      box: HELMET_BOX,
      color: stripe,
      field: (x, y, z) => unite(peak(x, y, z), screws(x, y, z), 0.004),
      material: 'body',
    },
    {
      box: HELMET_BOX,
      color: trim,
      // Their strap goes around the helmet
      field: (x, y, z) => {
        const strap = intersect(
          surface(x, y, z) - 0.004,
          Math.abs(y + 0.004 - 0.06 * z) - 0.019,
          0.004,
        );
        const frame = intersect(
          Math.max(mask(x, y, z), 0.05 - z),
          getOutline(x, y),
          0.008,
        );
        return Math.min(frame, Math.max(strap, z - 0.1));
      },
      material: 'matte',
    },
    {
      box: HELMET_BOX,
      color: '#ffffff',
      field: (x, y, z) =>
        intersect(
          Math.max(mask(x, y, z) - 0.002, 0.05 - z),
          getOutline(x, y) + 0.01,
          0.003,
        ),
      material: 'darkGlass',
    },
  ];
}
