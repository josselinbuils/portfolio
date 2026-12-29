import { type Camera } from '../../models/Camera';
import { type Viewport } from '../../models/Viewport';
import { areFloatEquals } from '../areFloatEquals';
import { changePointSpace } from '../changePointSpace';
import { getRotationMatrix } from '../math/getRotationMatrix';
import { M3 } from '../math/Matrix3';
import { V } from '../math/Vector';
import { moveToPosition } from '../slices';

export function startRotate(
  viewport: Viewport,
  downEvent: MouseEvent,
): (moveEvent: MouseEvent) => void {
  if (!viewport.dataset.is3D) {
    throw new Error('Unable to rotate on a 2D dataset');
  }

  const { camera, dataset, height, width } = viewport;
  const volume = dataset.volume!;
  const trackballCenter = projectOnViewport(volume.center, viewport);
  // Point of the volume that keeps its place
  const pivot = viewport.is3D()
    ? volume.center
    : changePointSpace(trackballCenter, viewport, dataset);

  const trackballRadius = Math.min(width, height) / 2;
  const cursorStartPosition = [downEvent.offsetX, downEvent.offsetY, 0];
  const left = downEvent.clientX - downEvent.offsetX;
  const top = downEvent.clientY - downEvent.offsetY;
  let previousVector = computeTrackball(
    trackballCenter,
    trackballRadius,
    cursorStartPosition,
  );

  return (moveEvent: MouseEvent) => {
    const cursorOffset = [moveEvent.clientX - left, moveEvent.clientY - top, 0];
    const currentVector = computeTrackball(
      trackballCenter,
      trackballRadius,
      cursorOffset,
    );

    if (V(currentVector).equals(previousVector)) {
      return;
    }

    const { angle, axis } = computeRotation(previousVector, currentVector);
    // The viewport may be resized meanwhile
    const imageCenter = projectOnViewport(pivot, viewport);

    // Centers the pivot on the viewport
    camera.eyePoint = V(pivot).sub(camera.getDirection());
    camera.lookPoint = pivot.slice();
    rotateCamera(camera, axis, angle);

    const direction = camera.getDirection();

    // Applies the initial pan again
    camera.lookPoint = changePointSpace(
      [viewport.width - imageCenter[0], viewport.height - imageCenter[1], 0],
      viewport,
      dataset,
    );

    if (viewport.is3D()) {
      // Puts the look point on the periphery of the volume
      const correctionVector = V(direction).scale(
        -volume.getOrientedDimensionMm(direction) / 2,
      );
      camera.lookPoint = V(camera.lookPoint).add(correctionVector).smooth();
    }

    camera.eyePoint = V(camera.lookPoint).sub(direction);
    camera.baseFieldOfView = volume.getOrientedDimensionMm(camera.upVector);

    if (!viewport.is3D()) {
      // The pivot of a cut may be out of the volume
      moveToPosition(viewport, V(camera.lookPoint).dot(direction));
    }

    previousVector = currentVector;
  };
}

function computeRotation(
  previous: number[],
  current: number[],
): { angle: number; axis: number[] } {
  const axis = V(current).cross(previous).normalize();
  const angle = V(previous).angle(current);
  return { angle, axis };
}

function computeTrackball(
  center: number[],
  radius: number,
  cursorOffset: number[],
): number[] {
  const fromCenter = V(cursorOffset).sub(center);
  const fromCenterNorm = V(fromCenter).norm();

  // fromCenter cannot be longer than the trackball radius
  if (fromCenterNorm > radius) {
    fromCenter.scale(radius / fromCenterNorm);
  }

  const fromCenterNormSquared = V(fromCenter).dot(fromCenter);
  const radiusSquared = radius ** 2;

  fromCenter[2] = !areFloatEquals(fromCenterNormSquared, radiusSquared)
    ? -Math.sqrt(radiusSquared - fromCenterNormSquared)
    : 0;

  return fromCenter;
}

/** In viewport pixels. */
function projectOnViewport(point: number[], viewport: Viewport): number[] {
  const [x, y] = changePointSpace(point, viewport.dataset, viewport);
  return [x, y, 0];
}

function rotateCamera(camera: Camera, axis: number[], angle: number): void {
  const newCameraBasis = M3(camera.getWorldBasis())
    .transpose()
    .mulMat(getRotationMatrix(axis, angle))
    .transpose();

  camera.eyePoint = V(camera.lookPoint).sub(V(newCameraBasis[2]).normalize());
  camera.upVector = V(newCameraBasis[1]).neg().normalize();
}
