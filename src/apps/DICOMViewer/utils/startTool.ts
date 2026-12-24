import { type MouseTool } from '../interfaces/MouseTool';
import { type Viewport } from '../models/Viewport';

/** Starts a tool and returns the listener of the pointer moves. */
export type ToolStarter = (
  viewport: Viewport,
  downEvent: MouseEvent,
) => (moveEvent: MouseEvent) => void;

const starters: Record<MouseTool, () => Promise<ToolStarter>> = {
  paging: async () => (await import('./tools/startPaging')).startPaging,
  pan: async () => (await import('./tools/startPan')).startPan,
  rotate: async () => (await import('./tools/startRotate')).startRotate,
  windowing: async () =>
    (await import('./tools/startWindowing')).startWindowing,
  zoom: async () => (await import('./tools/startZoom')).startZoom,
};

export async function startTool(
  downEvent: MouseEvent,
  viewport: Viewport,
  tool: MouseTool | ToolStarter,
): Promise<void> {
  const abortController = new AbortController();
  const { signal } = abortController;

  const upListener = () => {
    abortController.abort();
    viewport.draft = false;
  };
  window.addEventListener('pointerup', upListener, { signal });
  window.addEventListener('pointercancel', upListener, { signal });

  const start = typeof tool === 'function' ? tool : await starters[tool]();

  if (!signal.aborted) {
    viewport.draft = true;
    window.addEventListener('pointermove', start(viewport, downEvent), {
      signal,
    });
  }
}
