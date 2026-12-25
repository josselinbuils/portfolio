import { type SketchTool } from '../store/useCADStore';
import { type SketchShape } from '../types/Feature';

/** The other tools pick parts of the sketch. */
export function isDrawingTool(tool: SketchTool): tool is SketchShape['type'] {
  return ['arc', 'circle', 'line', 'polyline', 'rectangle'].includes(tool);
}
