import { type DrawingTool, type SketchTool } from '../store/useCADStore';

/** The other tools pick parts of the sketch. */
export function isDrawingTool(tool: SketchTool): tool is DrawingTool {
  return ['arc', 'circle', 'line', 'picture', 'rectangle', 'spline'].includes(
    tool,
  );
}
