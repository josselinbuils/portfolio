import { type Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { V } from '../../../utils/math/Vector';
import { moveToPosition } from '../../../utils/slices';
import { type ToolStarter } from '../../../utils/startTool';
import { getCrossing, turnPlane } from './planes';

/** Moves the other planes to the pointer. */
export function createMoveTool(panes: Viewport[]): ToolStarter {
  return (viewport, downEvent) => {
    const getPosition = trackPointer(downEvent);

    const moveListener = (event: MouseEvent) => {
      const point = changePointSpace(
        [...getPosition(event), 0],
        viewport,
        viewport.dataset,
      );
      for (const pane of panes) {
        if (pane !== viewport) {
          moveToPosition(pane, V(point).dot(pane.camera.getDirection()));
        }
      }
    };
    moveListener(downEvent);

    return moveListener;
  };
}

/** Turns the cut around the crossing of the planes, as the pointer does. */
export function createTurnTool([cut, ...planes]: Viewport[]): ToolStarter {
  return (viewport, downEvent) => {
    const getPosition = trackPointer(downEvent);
    const crossing = getCrossing(planes);
    const [centerX, centerY] = changePointSpace(
      crossing,
      viewport.dataset,
      viewport,
    );
    const getAngle = (event: MouseEvent) => {
      const [x, y] = getPosition(event);
      return Math.atan2(y - centerY, x - centerX);
    };
    let previousAngle = getAngle(downEvent);

    return (moveEvent) => {
      const angle = getAngle(moveEvent);
      turnPlane(
        cut,
        viewport.camera.getDirection(),
        crossing,
        angle - previousAngle,
      );
      previousAngle = angle;
    };
  };
}

/** Gives the position of the pointer in the pane, whose size its parent has. */
function trackPointer({
  target,
}: MouseEvent): (event: MouseEvent) => [x: number, y: number] {
  const { left, top } = (
    target as HTMLElement
  ).parentElement!.getBoundingClientRect();

  return ({ clientX, clientY }) => [clientX - left, clientY - top];
}
