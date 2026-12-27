import { type Viewport } from '../models/Viewport';
import { V } from './math/Vector';

const PAN_LIMIT = 0.02; // In heights of the viewport

export type Slices = {
  count: number;
  index: number;
  /** In mm. */
  spacing: number;
};

/**
 * The point looked at: the center of the viewport once the image is panned,
 * otherwise the point kept from the other slices, brought to this one.
 */
export function getPoint({ camera, dataset, point }: Viewport): number[] {
  const { fieldOfView, lookPoint } = camera;
  const direction = camera.getDirection();
  const pan = V(lookPoint).sub(dataset.volume!.center).cross(direction).norm();

  if (point === undefined || pan > PAN_LIMIT * fieldOfView) {
    return lookPoint;
  }
  const distance = V(lookPoint).sub(point).dot(direction);
  return V(point).add(V(direction).scale(distance));
}

/** Slices crossed when moving along the direction of the camera. */
export function getSlices(viewport: Viewport): Slices {
  const { camera, dataset } = viewport;
  const direction = camera.getDirection();
  const count =
    dataset.volume !== undefined
      ? Math.round(dataset.volume.getOrientedDimensionVoxels(direction))
      : dataset.frames.length;
  const { max, min } = dataset.getLimitsAlongAxe(direction);
  const length = max.positionOnAxe - min.positionOnAxe;
  const position = V(camera.lookPoint).dot(direction) - min.positionOnAxe;

  return {
    count,
    // Always the same one between two slices, whatever the rounding errors
    index:
      count > 1
        ? Math.round(Number(((position / length) * (count - 1)).toFixed(6)))
        : 0,
    spacing: count > 1 ? length / (count - 1) : Infinity,
  };
}

/** Moves the camera along its direction, without leaving the dataset. */
export function moveToPosition(viewport: Viewport, position: number): void {
  const { camera, dataset } = viewport;
  const direction = camera.getDirection();
  const { max, min } = dataset.getLimitsAlongAxe(direction);
  const boundedPosition = Math.min(
    Math.max(position, min.positionOnAxe),
    max.positionOnAxe,
  );
  const distance = boundedPosition - V(camera.lookPoint).dot(direction);

  if (Math.abs(distance) > Number.EPSILON) {
    camera.lookPoint = V(camera.lookPoint).add(V(direction).scale(distance));
    camera.eyePoint = V(camera.lookPoint).sub(direction);
  }
}

export function moveToSlice(viewport: Viewport, index: number): void {
  const { count } = getSlices(viewport);
  const { max, min } = viewport.dataset.getLimitsAlongAxe(
    viewport.camera.getDirection(),
  );

  if (count > 1) {
    moveToPosition(
      viewport,
      min.positionOnAxe +
        (index / (count - 1)) * (max.positionOnAxe - min.positionOnAxe),
    );
  }
}
