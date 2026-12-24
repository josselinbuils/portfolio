import { faObjectGroup } from '@fortawesome/free-solid-svg-icons/faObjectGroup';

import { MAIN_BUTTON } from '../../constants';
import {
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
  onMouseDown: handleSelect,
} satisfies ToolDescriptor;

function handleSelect(event: MouseEvent, data: ToolListenerData) {
  if (event.button !== MAIN_BUTTON || dragSelection(event, data)) {
    return;
  }

  const { mainCanvas } = data;
  const start = getPositionInCanvas(event, mainCanvas);

  clearSelection();

  function onMouseMove(moveEvent: MouseEvent) {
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
  }

  function onMouseUp() {
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  }

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}
