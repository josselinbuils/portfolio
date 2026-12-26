import { faEraser } from '@fortawesome/free-solid-svg-icons/faEraser';
import { faPencil } from '@fortawesome/free-solid-svg-icons/faPencil';

import { MAIN_BUTTON, SECONDARY_BUTTON } from '../../constants';
import {
  type ToolDescriptor,
  type ToolListenerData,
} from '../../types/ToolDescriptor';
import { getCanvasContext } from '../../utils/getCanvasContext';
import {
  getExactPositionInCanvas,
  type Position,
} from '../../utils/getPositionInCanvas';
import { usePaletteStore } from '../palette/usePaletteStore';
import { lineWidthShortcuts } from './lineWidthShortcuts';
import { useDrawStore } from './useDrawStore';

export const eraserDescriptor = {
  description: 'Eraser',
  icon: faEraser,
  name: 'eraser' as const,
  onMouseDown: handleEraser,
  shortcuts: lineWidthShortcuts,
} satisfies ToolDescriptor;

export const pencilDescriptor = {
  description: 'Pencil',
  icon: faPencil,
  name: 'pencil' as const,
  onMouseDown: handlePencil,
  shortcuts: lineWidthShortcuts,
} satisfies ToolDescriptor;

/** Follows the pointer with curves that go through the middle of its positions. */
function drawStroke(
  event: MouseEvent,
  { mainCanvas, snapshot }: ToolListenerData,
  color: string,
  operation: GlobalCompositeOperation,
): void {
  const context = getCanvasContext(mainCanvas);
  const { lineWidth } = useDrawStore.getState();
  let position = getExactPositionInCanvas(event, mainCanvas);
  let middle = position;

  snapshot();

  context.lineWidth = lineWidth;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.globalCompositeOperation = operation;
  context.beginPath();
  context.arc(position.x, position.y, lineWidth / 2, 0, Math.PI * 2);
  context.fill();

  function draw(positions: Position[]) {
    context.beginPath();
    context.moveTo(middle.x, middle.y);

    for (const { x, y } of positions) {
      const { x: lastX, y: lastY } = position;

      position = { x, y };
      middle = { x: (lastX + x) / 2, y: (lastY + y) / 2 };
      context.quadraticCurveTo(lastX, lastY, middle.x, middle.y);
    }
    context.stroke();
  }

  function onPointerMove(moveEvent: PointerEvent) {
    // Not every browser gives the positions between two frames
    const events =
      (moveEvent as Partial<PointerEvent>).getCoalescedEvents?.() ?? [];

    draw(
      (events.length > 0 ? events : [moveEvent]).map((pointerEvent) =>
        getExactPositionInCanvas(pointerEvent, mainCanvas),
      ),
    );
  }

  function onMouseUp() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('mouseup', onMouseUp);
    // Goes to the end, further than the last middle
    draw([position]);
    context.globalCompositeOperation = 'source-over';
  }

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('mouseup', onMouseUp);
}

function handleEraser(event: MouseEvent, data: ToolListenerData): void {
  if (event.button === MAIN_BUTTON) {
    drawStroke(event, data, '#000', 'destination-out');
  }
}

function handlePencil(event: MouseEvent, data: ToolListenerData): void {
  if (![MAIN_BUTTON, SECONDARY_BUTTON].includes(event.button)) {
    return;
  }
  const { fillColor, strokeColor } = usePaletteStore.getState();

  drawStroke(
    event,
    data,
    event.button === MAIN_BUTTON ? strokeColor : fillColor,
    'source-over',
  );
}
