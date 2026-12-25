import { Vector3 } from 'three';

import { getPlaneAxes } from '../../../utils/plane';

const SEAM_ANGLE = 1;

/** Every curved surface is described by a profile turning around an axis. */
export type Surface = {
  /** Half-angle at the apex of a cone. */
  angle: number;
  axisX: number;
  axisY: number;
  axisZ: number;
  kind: 'cone' | 'cylinder' | 'plane' | 'sphere' | 'torus';
  /** Distance from the axis to the surface, or to the center of the tube. */
  radius: number;
  /** Radius of the tube of a torus, or of a sphere. */
  tube: number;
  /** Origin, on the axis. */
  x: number;
  y: number;
  z: number;
};

export function createSurface(
  kind: Surface['kind'],
  origin: Vector3,
  axis: Vector3,
  sizes: Partial<Pick<Surface, 'angle' | 'radius' | 'tube'>> = {},
): Surface {
  const { x: axisX, y: axisY, z: axisZ } = axis.clone().normalize();
  const { x, y, z } = origin;

  return {
    angle: 0,
    axisX,
    axisY,
    axisZ,
    kind,
    radius: 0,
    tube: 0,
    x,
    y,
    z,
    ...sizes,
  };
}

/** Angle around the axis. */
export function getAngle(surface: Surface, point: Vector3): number {
  const { x, y } = getPlaneAxes({ normal: getAxis(surface).toArray() });
  const offset = point.clone().sub(getOrigin(surface));

  return Math.atan2(
    offset.dot(new Vector3(...y)),
    offset.dot(new Vector3(...x)),
  );
}

export function getAxis({ axisX, axisY, axisZ }: Surface): Vector3 {
  return new Vector3(axisX, axisY, axisZ).normalize();
}

/** Positive outside of the tube, or away from the axis. */
export function getDistance(surface: Surface, point: Vector3): number {
  const { angle, kind, radius, tube } = surface;
  const [r, z] = getProfilePoint(surface, point);

  switch (kind) {
    case 'cone':
      return (r - radius) * Math.cos(angle) - z * Math.sin(angle);
    case 'cylinder':
      return r - radius;
    case 'plane':
      return z;
    case 'sphere':
    case 'torus':
      return Math.hypot(r - radius, z) - tube;
  }
}

/** Unit vector in the direction where the distance increases. */
export function getNormal(surface: Surface, point: Vector3): Vector3 {
  const { angle, kind, radius } = surface;
  const axis = getAxis(surface);

  if (kind === 'plane') {
    return axis;
  }
  const [r, z] = getProfilePoint(surface, point);
  const radial = point
    .clone()
    .sub(getOrigin(surface))
    .projectOnPlane(axis)
    .normalize();

  return kind === 'sphere' || kind === 'torus'
    ? radial
        .multiplyScalar(r - radius)
        .addScaledVector(axis, z)
        .normalize()
    : radial
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(axis, -Math.sin(angle));
}

export function getOrigin({ x, y, z }: Surface): Vector3 {
  return new Vector3(x, y, z);
}

/** Distance from the axis, then position along it. */
export function getProfilePoint(
  { axisX, axisY, axisZ, x, y, z }: Surface,
  point: Vector3,
): [number, number] {
  const length = Math.hypot(axisX, axisY, axisZ);
  const dx = point.x - x;
  const dy = point.y - y;
  const dz = point.z - z;
  const height = (dx * axisX + dy * axisY + dz * axisZ) / length;

  return [
    Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - height * height)),
    height,
  ];
}

/** Total variation of an angle along a line. */
export function getSweep(angles: number[]): number {
  return angles.slice(1).reduce((sweep, angle, index) => {
    const step = angle - angles[index];
    return sweep + step - 2 * Math.PI * Math.round(step / (2 * Math.PI));
  }, 0);
}

/**
 * Directions in which a surface closes on itself. The angle is 0 on the
 * constraint, away from where the coordinates of the surface start.
 */
export function getTurns(
  surface: Surface,
): { constraint: Surface; getAngle: (point: Vector3) => number }[] {
  if (surface.kind === 'plane') {
    return [];
  }
  const axis = getAxis(surface);
  const origin = getOrigin(surface);
  const { x, y } = getPlaneAxes({ normal: axis.toArray() });
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

  return [
    {
      constraint: createSurface(
        'plane',
        origin,
        new Vector3(...y)
          .multiplyScalar(Math.cos(SEAM_ANGLE))
          .addScaledVector(new Vector3(...x), -Math.sin(SEAM_ANGLE)),
      ),
      getAngle: (point) => wrap(getAngle(surface, point) - SEAM_ANGLE),
    },
    ...(surface.kind === 'torus'
      ? [
          {
            constraint: createSurface(
              'plane',
              origin
                .clone()
                .addScaledVector(axis, surface.tube * Math.sin(SEAM_ANGLE)),
              axis,
            ),
            getAngle: (point: Vector3) => {
              const [r, z] = getProfilePoint(surface, point);
              return wrap(Math.atan2(z, r - surface.radius) - SEAM_ANGLE);
            },
          },
        ]
      : []),
  ];
}

/** Slides the origin of a cylinder or a cone along its axis, to face a point. */
export function moveOrigin(surface: Surface, point: Vector3): Surface {
  if (surface.kind === 'sphere' || surface.kind === 'torus') {
    return surface;
  }
  const [, height] = getProfilePoint(surface, point);
  const { x, y, z } = getOrigin(surface).addScaledVector(
    getAxis(surface),
    height,
  );
  return {
    ...surface,
    radius: surface.radius + height * Math.tan(surface.angle),
    x,
    y,
    z,
  };
}

/** Moves a point onto surfaces that cross or touch each other near it. */
export function projectOnSurfaces(
  point: Vector3,
  surfaces: Surface[],
  tolerance: number,
): Vector3 {
  let projection = projectOnEach(point, surfaces);

  // The projections do not converge to the contact line of tangent surfaces
  surfaces.forEach((a, index) =>
    surfaces.slice(index + 1).forEach((b) => {
      if (
        (a.kind !== 'plane' || b.kind !== 'plane') &&
        Math.abs(getNormal(a, projection).dot(getNormal(b, projection))) > 0.95
      ) {
        const contact = projectOnEach(alignNormals(projection, a, b), surfaces);
        if (
          surfaces.every(
            (surface) => Math.abs(getDistance(surface, contact)) < tolerance,
          )
        ) {
          projection = contact;
        }
      }
    }),
  );
  return projection;
}

/** Newton's method: finds where two surfaces have the same normal. */
function alignNormals(point: Vector3, a: Surface, b: Surface): Vector3 {
  const aligned = point.clone();
  const getGap = (position: Vector3) => {
    const normal = getNormal(a, position);
    const otherNormal = getNormal(b, position);

    return normal.addScaledVector(
      otherNormal,
      -Math.sign(normal.dot(otherNormal)),
    );
  };

  for (let step = 0; step < 5; step++) {
    const gap = getGap(aligned);
    const length = gap.length();

    if (length < 1e-9) {
      break;
    }
    const direction = gap.divideScalar(length);
    const next = aligned.clone().addScaledVector(direction, 1e-4);
    const slope = (getGap(next).dot(direction) - length) / 1e-4;
    aligned.addScaledVector(direction, -length / slope);
  }
  return aligned;
}

function projectOnEach(point: Vector3, surfaces: Surface[]): Vector3 {
  const projection = point.clone();

  for (let step = 0; step < 100; step++) {
    let error = 0;

    for (const surface of surfaces) {
      const distance = getDistance(surface, projection);
      projection.addScaledVector(getNormal(surface, projection), -distance);
      error = Math.max(error, Math.abs(distance));
    }
    if (error < 1e-9) {
      break;
    }
  }
  return projection;
}
