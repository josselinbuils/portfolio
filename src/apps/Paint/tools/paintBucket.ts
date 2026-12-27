import { faFillDrip } from '@fortawesome/free-solid-svg-icons/faFillDrip';

import { throttle } from '@/platform/utils/throttle';

import { MAIN_BUTTON, SECONDARY_BUTTON } from '../constants';
import {
  type Gesture,
  type ToolDescriptor,
  type ToolListenerData,
} from '../types/ToolDescriptor';
import { hexToRgba } from '../utils/color';
import { getCanvasContext } from '../utils/getCanvasContext';
import { getPositionInCanvas } from '../utils/getPositionInCanvas';
import { fillArea } from './helpers/fillArea';
import { usePaletteStore } from './palette/usePaletteStore';
import { useSelectionStore } from './selection/useSelectionStore';
import { toPath } from './selection/utils/toPath';

export const paintBucketDescriptor = {
  description: 'Paint bucket',
  icon: faFillDrip,
  name: 'paintBucket' as const,
  onPointerDown: handlePaintBucket,
} satisfies ToolDescriptor;

function handlePaintBucket(
  event: PointerEvent,
  { getRevision, mainCanvas, snapshot }: ToolListenerData,
): Gesture | undefined {
  if (![MAIN_BUTTON, SECONDARY_BUTTON].includes(event.button)) {
    return;
  }

  const context = getCanvasContext(mainCanvas);
  const { x, y } = getPositionInCanvas(event, mainCanvas);
  const { height, width } = mainCanvas;

  if (x < 0 || y < 0 || x >= width || y >= height) {
    return;
  }

  snapshot();

  const { selection } = useSelectionStore.getState();
  const { fillColor, strokeColor } = usePaletteStore.getState();
  const activeColor = event.button === MAIN_BUTTON ? strokeColor : fillColor;

  if (selection) {
    context.fillStyle = activeColor;
    context.fill(toPath(selection));
    return;
  }

  const originalData = context.getImageData(0, 0, width, height).data;
  const area = { height, width, x, y };
  const revision = getRevision();

  function fill(tolerance: number) {
    const data = fillArea(
      originalData,
      area,
      hexToRgba(activeColor),
      tolerance,
    );
    context.putImageData(new ImageData(data, width, height), 0, 0);
  }

  fill(1);

  return {
    move: throttle((moveEvent: PointerEvent) => {
      const pos = getPositionInCanvas(moveEvent, mainCanvas);

      // The fill can be dropped or undone in the meantime
      if (revision === getRevision()) {
        fill(
          Math.min(255, 1 + Math.round(Math.hypot(pos.x - x, pos.y - y) * 0.5)),
        );
      }
    }, 200),
  };
}
