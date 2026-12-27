import { type MouseTool } from '../interfaces/MouseTool';
import { type Viewport } from '../models/Viewport';
import { startMeasure } from './tools/startMeasure';
import { startPaging } from './tools/startPaging';
import { startPan } from './tools/startPan';
import { startRotate } from './tools/startRotate';
import { startWindowing } from './tools/startWindowing';
import { startZoom } from './tools/startZoom';
import { saveState } from './tools/utils/saveState';

/** The two fingers of a pinch do not land together. */
const PINCH_DELAY_MS = 300;

/** Starts a tool and returns the listener of the pointer moves. */
export type ToolStarter = (
  viewport: Viewport,
  downEvent: MouseEvent,
) => (moveEvent: MouseEvent) => void;

const starters: Record<MouseTool, ToolStarter> = {
  measure: startMeasure,
  paging: startPaging,
  pan: startPan,
  rotate: startRotate,
  windowing: startWindowing,
  zoom: startZoom,
};

export function startTool(
  downEvent: PointerEvent,
  viewport: Viewport,
  tool: MouseTool | ToolStarter,
  /** All those that the tool changes. */
  viewports = [viewport],
): void {
  const { isPrimary, pointerId, timeStamp } = downEvent;

  // The other fingers only zoom
  if (!isPrimary) {
    return;
  }
  const abortController = new AbortController();
  const { signal } = abortController;
  const start = typeof tool === 'function' ? tool : starters[tool];

  const undo = saveState(viewports);
  const moveListener = start(viewport, downEvent);

  const upListener = (event: PointerEvent) => {
    if (event.pointerId === pointerId) {
      abortController.abort();
    }
  };
  window.addEventListener('pointerup', upListener, { signal });
  window.addEventListener('pointercancel', upListener, { signal });

  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === pointerId) {
        moveListener(event);
      }
    },
    { signal },
  );

  window.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length > 1) {
        abortController.abort();

        if (event.timeStamp - timeStamp < PINCH_DELAY_MS) {
          undo();
        }
      }
    },
    { signal },
  );
}
