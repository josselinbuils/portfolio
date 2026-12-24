import { type Viewport } from '../../models/Viewport';
import { V } from '../math/Vector';
import { moveToPosition } from '../slices';

const PAGING_SENSIBILITY = 1.2;

export function startPaging(
  viewport: Viewport,
  downEvent: MouseEvent,
): (moveEvent: MouseEvent) => void {
  const { camera, dataset } = viewport;
  const direction = camera.getDirection();
  const startPosition = V(camera.lookPoint).dot(direction);
  const { max, min } = dataset.getLimitsAlongAxe(direction);

  return (moveEvent: MouseEvent) => {
    const sensitivity =
      ((max.positionOnAxe - min.positionOnAxe) / viewport.height) *
      PAGING_SENSIBILITY;

    moveToPosition(
      viewport,
      startPosition + (downEvent.clientY - moveEvent.clientY) * sensitivity,
    );
  };
}
