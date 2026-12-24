import { faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons/faWandMagicSparkles';

import { throttle } from '@/platform/utils/throttle';

import { MAIN_BUTTON } from '../../constants';
import {
  type ToolDescriptor,
  type ToolListenerData,
} from '../../types/ToolDescriptor';
import { getCanvasContext } from '../../utils/getCanvasContext';
import { getPositionInCanvas } from '../../utils/getPositionInCanvas';
import { clearSelection } from './utils/clearSelection';
import { floodFill } from './utils/floodFill';
import { selectMask } from './utils/selectMask';

export const magicWandDescriptor = {
  description: 'Magic wand',
  icon: faWandMagicSparkles,
  name: 'magicWand' as const,
  onMouseDown: handleMagicWand,
} satisfies ToolDescriptor;

function applyMagicWand(
  imageData: ImageData,
  clickX: number,
  clickY: number,
  tolerance: number,
): void {
  const { height, width } = imageData;
  const colorMatch = computeColorMatch(
    imageData,
    imageData.data[(clickY * width + clickX) * 4],
    imageData.data[(clickY * width + clickX) * 4 + 1],
    imageData.data[(clickY * width + clickX) * 4 + 2],
    imageData.data[(clickY * width + clickX) * 4 + 3],
    tolerance,
  );
  const mask = floodFill(colorMatch, clickX, clickY, width, height);

  selectMask(mask, width);
}

function computeColorMatch(
  imageData: ImageData,
  targetR: number,
  targetG: number,
  targetB: number,
  targetA: number,
  tolerance: number,
): Uint8Array {
  const pixelCount = imageData.width * imageData.height;
  const threshold = tolerance * 4;

  const colorMatch = new Uint8Array(pixelCount);
  for (let index = 0; index < pixelCount; index++) {
    const byteIndex = index * 4;
    const dist =
      Math.abs(imageData.data[byteIndex] - targetR) +
      Math.abs(imageData.data[byteIndex + 1] - targetG) +
      Math.abs(imageData.data[byteIndex + 2] - targetB) +
      Math.abs(imageData.data[byteIndex + 3] - targetA);
    colorMatch[index] = dist <= threshold ? 1 : 0;
  }
  return colorMatch;
}

function handleMagicWand(
  event: MouseEvent,
  { mainCanvas }: ToolListenerData,
): void {
  if (event.button !== MAIN_BUTTON) {
    return;
  }
  clearSelection();

  const { x, y } = getPositionInCanvas(event, mainCanvas);
  const { height, width } = mainCanvas;
  const imageData = getCanvasContext(mainCanvas).getImageData(
    0,
    0,
    width,
    height,
  );

  applyMagicWand(imageData, x, y, 1);

  const onMouseMove = throttle((moveEvent: MouseEvent) => {
    const pos = getPositionInCanvas(moveEvent, mainCanvas);
    const tolerance = Math.min(
      255,
      1 + Math.round(Math.hypot(pos.x - x, pos.y - y) * 0.5),
    );
    applyMagicWand(imageData, x, y, tolerance);
  }, 200);

  function onMouseUp() {
    window.removeEventListener('mousemove', onMouseMove as EventListener);
    window.removeEventListener('mouseup', onMouseUp);
  }

  window.addEventListener('mousemove', onMouseMove as EventListener);
  window.addEventListener('mouseup', onMouseUp);
}
