import { type Point3 } from '../../../types/Feature';

/** Angles of the camera around its target, zero being the front for the azimuth. */
export type ViewAngles = { azimuth: number; polar: number };

/** Keeps the camera off the vertical axis, where its azimuth is undefined. */
const MIN_POLAR = 1e-4;

export const HOME_VIEW: ViewAngles = {
  azimuth: Math.PI / 5,
  polar: Math.PI / 3.2,
};

/** Angles to look straight at a plane. */
export function getViewAngles([x, y, z]: Point3): ViewAngles {
  return {
    azimuth: Math.hypot(x, y) < 1e-6 ? 0 : Math.atan2(x, -y),
    polar: Math.acos(z),
  };
}

/** Direction from the target to the camera. */
export function getViewDirection({ azimuth, polar }: ViewAngles): Point3 {
  const safePolar = Math.min(Math.max(polar, MIN_POLAR), Math.PI - MIN_POLAR);

  return [
    Math.sin(safePolar) * Math.sin(azimuth),
    -Math.sin(safePolar) * Math.cos(azimuth),
    Math.cos(safePolar),
  ];
}

/** Takes the shortest way around. */
export function interpolateAngles(
  from: ViewAngles,
  to: ViewAngles,
  ratio: number,
): ViewAngles {
  const turn = 2 * Math.PI;
  const difference = (to.azimuth - from.azimuth) % turn;
  const azimuthChange =
    Math.abs(difference) > Math.PI
      ? difference - Math.sign(difference) * turn
      : difference;

  return {
    azimuth: from.azimuth + azimuthChange * ratio,
    polar: from.polar + (to.polar - from.polar) * ratio,
  };
}
