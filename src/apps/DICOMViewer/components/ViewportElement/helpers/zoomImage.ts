import { ZOOM_MAX, ZOOM_MIN } from '../../../constants';
import { type Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { V } from '../../../utils/math/Vector';

/**
 * Brings what is under a point of the viewport to another one, once zoomed.
 */
export function zoomImage(
  viewport: Viewport,
  factor: number,
  from: number[],
  to = from,
): void {
  const { camera, dataset } = viewport;
  const { baseFieldOfView, fieldOfView } = camera;
  const direction = camera.getDirection();
  const target = changePointSpace([...from, 0], viewport, dataset);

  camera.fieldOfView = Math.min(
    Math.max(fieldOfView / factor, baseFieldOfView / ZOOM_MAX),
    baseFieldOfView / ZOOM_MIN,
  );
  camera.lookPoint = V(camera.lookPoint)
    .add(target)
    .sub(changePointSpace([...to, 0], viewport, dataset));
  camera.eyePoint = V(camera.lookPoint).sub(direction);
}
