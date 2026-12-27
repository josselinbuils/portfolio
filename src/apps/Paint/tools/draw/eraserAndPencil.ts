import { faEraser } from '@fortawesome/free-solid-svg-icons/faEraser';
import { faPencil } from '@fortawesome/free-solid-svg-icons/faPencil';

import { MAIN_BUTTON, SECONDARY_BUTTON } from '../../constants';
import {
  type Gesture,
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
  onPointerDown: handleEraser,
  shortcuts: lineWidthShortcuts,
  startsAtOnce: true,
} satisfies ToolDescriptor;

export const pencilDescriptor = {
  description: 'Pencil',
  icon: faPencil,
  name: 'pencil' as const,
  onPointerDown: handlePencil,
  shortcuts: lineWidthShortcuts,
  startsAtOnce: true,
} satisfies ToolDescriptor;

/** Follows the pointer with curves that go through the middle of its positions. */
function drawStroke(
  event: PointerEvent,
  { mainCanvas, snapshot }: ToolListenerData,
  color: string,
  operation: GlobalCompositeOperation,
): Gesture {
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

  function cancel() {
    context.globalCompositeOperation = 'source-over';
  }

  return {
    cancel,
    end: () => {
      // Goes to the end, further than the last middle
      draw([position]);
      cancel();
    },
    move: (moveEvent) => {
      // Not every browser gives the positions between two frames
      const events =
        (moveEvent as Partial<PointerEvent>).getCoalescedEvents?.() ?? [];

      draw(
        (events.length > 0 ? events : [moveEvent]).map((pointerEvent) =>
          getExactPositionInCanvas(pointerEvent, mainCanvas),
        ),
      );
    },
  };
}

function handleEraser(
  event: PointerEvent,
  data: ToolListenerData,
): Gesture | undefined {
  if (event.button === MAIN_BUTTON) {
    return drawStroke(event, data, '#000', 'destination-out');
  }
}

function handlePencil(
  event: PointerEvent,
  data: ToolListenerData,
): Gesture | undefined {
  if (![MAIN_BUTTON, SECONDARY_BUTTON].includes(event.button)) {
    return;
  }
  const { fillColor, strokeColor } = usePaletteStore.getState();

  return drawStroke(
    event,
    data,
    event.button === MAIN_BUTTON ? strokeColor : fillColor,
    'source-over',
  );
}
