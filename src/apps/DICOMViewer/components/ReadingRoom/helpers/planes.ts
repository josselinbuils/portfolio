import { type Camera } from '../../../models/Camera';
import { type Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { getRotationMatrix } from '../../../utils/math/getRotationMatrix';
import { M3 } from '../../../utils/math/Matrix3';
import { V } from '../../../utils/math/Vector';
import { moveToPosition } from '../../../utils/slices';

const HANDLE_DISTANCE = 0.37; // From the point of the line, in viewport sizes
const HANDLE_MARGIN = 14;
const PARALLEL_LIMIT = 0.03;

/** Perpendicular to the X, Y and Z axes. */
const STRAIGHT_PLANES = ['sagittal', 'coronal', 'axial'];

/** In viewport pixels. */
export type PlaneLine = {
  /** Unit vector, towards the right. */
  direction: number[];
  /** The closest one to the crossing. */
  point: number[];
};

/** The point shared by three perpendicular planes. */
export function getCrossing(planes: Viewport[]): number[] {
  return planes.reduce(
    (crossing, { camera }) => {
      const direction = V(camera.getDirection());
      return crossing.add(direction.scale(direction.dot(camera.lookPoint)));
    },
    V(0, 0, 0),
  );
}

/** Where to grab a line, unless it is out of the viewport. */
export function getHandles(
  { direction, point }: PlaneLine,
  { height, width }: Pick<Viewport, 'height' | 'width'>,
): number[][] {
  const distance = HANDLE_DISTANCE * Math.min(height, width);
  // Part of the line inside the viewport
  let start = -Infinity;
  let end = Infinity;

  [width, height].forEach((size, axis) => {
    const limits = [HANDLE_MARGIN, size - HANDLE_MARGIN].map(
      (limit) => (limit - point[axis]) / (direction[axis] || Number.MIN_VALUE),
    );
    start = Math.max(start, Math.min(...limits));
    end = Math.min(end, Math.max(...limits));
  });

  if (start > end) {
    return [];
  }
  return [-distance, distance].map((position) => {
    const boundedPosition = Math.min(Math.max(position, start), end);
    return point.map(
      (value, axis) => value + direction[axis] * boundedPosition,
    );
  });
}

/** Where a plane cuts the viewport, unless they are parallel. */
export function getPlaneLine(
  viewport: Viewport,
  { camera }: Viewport,
  crossing: number[],
): PlaneLine | undefined {
  const normal = camera.getDirection();
  const [xSlope, ySlope] = viewport.camera
    .getWorldBasis()
    .map((axis) => V(axis).dot(normal));
  const slope = Math.hypot(xSlope, ySlope);

  if (slope < PARALLEL_LIMIT) {
    return undefined;
  }

  const [x, y] = changePointSpace(crossing, viewport.dataset, viewport);
  const distanceMm = V(camera.lookPoint).sub(crossing).dot(normal) / slope;
  const distance = (distanceMm * viewport.height) / viewport.camera.fieldOfView;
  const dx = xSlope / slope;
  const dy = ySlope / slope;

  return {
    direction: dy < 0 ? [-dy, dx] : [dy, -dx],
    point: [x + dx * distance, y + dy * distance],
  };
}

export function getTilt(camera: Camera): string {
  const weights = [...camera.getDirection()].map(Math.abs);
  const weight = Math.max(...weights);
  const angle = Math.round((Math.acos(Math.min(weight, 1)) * 180) / Math.PI);

  return angle > 0
    ? `${angle}° from ${STRAIGHT_PLANES[weights.indexOf(weight)]}`
    : 'not tilted';
}

/**
 * Turns a plane around an axis that goes through the pivot, in radians. The
 * volume keeps its place in the viewport.
 */
export function turnPlane(
  viewport: Viewport,
  axis: number[],
  pivot: number[],
  angle: number,
): void {
  const { camera, dataset } = viewport;
  const volume = dataset.volume!;
  const rotation = M3(getRotationMatrix(axis, angle));
  const basis = camera.getWorldBasis();
  const [x, y, z] = basis.map((vector) => V(rotation.mulVec(vector)));
  const pan = V(camera.lookPoint).sub(volume.center);
  const distance = V(camera.lookPoint).sub(pivot).dot(basis[2]);

  camera.upVector = V(y).neg();
  camera.lookPoint = V(volume.center)
    .add(x.scale(pan.dot(basis[0])))
    .add(y.scale(pan.dot(basis[1])));
  camera.eyePoint = V(camera.lookPoint).sub(z);
  camera.baseFieldOfView = volume.getOrientedDimensionMm(camera.upVector);
  moveToPosition(viewport, z.dot(pivot) + distance);
}
