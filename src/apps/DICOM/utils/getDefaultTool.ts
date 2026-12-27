import { type MouseTool } from '../interfaces/MouseTool';
import { type Viewport } from '../models/Viewport';

export function getDefaultTool(viewport: Viewport): MouseTool {
  if (viewport.is3D()) {
    return 'rotate';
  }
  return viewport.dataset.frames.length > 1 ? 'paging' : 'windowing';
}
