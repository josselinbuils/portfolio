import { type MouseTool } from '../interfaces/MouseTool';
import { type Viewport } from '../models/Viewport';
import { startMeasure } from './tools/startMeasure';
import { startPaging } from './tools/startPaging';
import { startPan } from './tools/startPan';
import { startRotate } from './tools/startRotate';
import { startWindowing } from './tools/startWindowing';
import { startZoom } from './tools/startZoom';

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
  downEvent: MouseEvent,
  viewport: Viewport,
  tool: MouseTool | ToolStarter,
): void {
  const abortController = new AbortController();
  const { signal } = abortController;
  const start = typeof tool === 'function' ? tool : starters[tool];

  const upListener = () => abortController.abort();
  window.addEventListener('pointerup', upListener, { signal });
  window.addEventListener('pointercancel', upListener, { signal });

  window.addEventListener('pointermove', start(viewport, downEvent), {
    signal,
  });
}
