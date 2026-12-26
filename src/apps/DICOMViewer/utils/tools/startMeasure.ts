import { type Measure } from '../../interfaces/Measure';
import { type Viewport } from '../../models/Viewport';
import { changePointSpace } from '../changePointSpace';
import { type ToolStarter } from '../startTool';

const MIN_DRAG = 4; // In pixels

/** Moves an end of a measure, without leaving its slice. */
export function createEndTool(measure: Measure, index: number): ToolStarter {
  return (viewport, { clientX, clientY }) => {
    const { dataset } = viewport;
    const [x, y, z] = changePointSpace(measure.ends[index], dataset, viewport);

    return (moveEvent) => {
      measure.ends[index] = changePointSpace(
        [x + moveEvent.clientX - clientX, y + moveEvent.clientY - clientY, z],
        viewport,
        dataset,
      );
      dataset.selectMeasure(measure);
    };
  };
}

export function startMeasure(
  viewport: Viewport,
  downEvent: MouseEvent,
): (moveEvent: MouseEvent) => void {
  const { clientX, clientY, offsetX, offsetY } = downEvent;
  const point = changePointSpace(
    [offsetX, offsetY, 0],
    viewport,
    viewport.dataset,
  );
  const direction = viewport.camera.getDirection();
  const moveEnd = createEndTool({ direction, ends: [point, point] }, 1)(
    viewport,
    downEvent,
  );
  let isDrawn = false;

  return (moveEvent) => {
    isDrawn ||=
      Math.hypot(moveEvent.clientX - clientX, moveEvent.clientY - clientY) >
      MIN_DRAG;

    if (isDrawn) {
      moveEnd(moveEvent);
    }
  };
}
