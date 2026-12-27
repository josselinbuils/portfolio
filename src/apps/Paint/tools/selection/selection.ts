import { faObjectGroup } from '@fortawesome/free-solid-svg-icons/faObjectGroup';

import { MAIN_BUTTON } from '../../constants';
import {
  type Gesture,
  type ToolDescriptor,
  type ToolListenerData,
} from '../../types/ToolDescriptor';
import { getPositionInCanvas } from '../../utils/getPositionInCanvas';
import { clearSelection } from './utils/clearSelection';
import { dragSelection } from './utils/dragSelection';
import { selectRect } from './utils/selectRect';

export const selectDescriptor = {
  description: 'Marquee select',
  dragsSelection: true,
  icon: faObjectGroup,
  name: 'select' as const,
  onPointerDown: handleSelect,
} satisfies ToolDescriptor;

function handleSelect(
  event: PointerEvent,
  data: ToolListenerData,
): Gesture | undefined {
  if (event.button !== MAIN_BUTTON) {
    return;
  }

  const drag = dragSelection(event, data);

  if (drag) {
    return drag;
  }

  const { mainCanvas } = data;
  const start = getPositionInCanvas(event, mainCanvas);

  clearSelection();

  return {
    move: (moveEvent) => {
      const { x, y } = getPositionInCanvas(moveEvent, mainCanvas);
      const height = Math.abs(y - start.y);
      const width = Math.abs(x - start.x);

      if (height > 1 && width > 1) {
        selectRect({
          height,
          width,
          x: Math.min(start.x, x),
          y: Math.min(start.y, y),
        });
      } else {
        clearSelection();
      }
    },
  };
}
