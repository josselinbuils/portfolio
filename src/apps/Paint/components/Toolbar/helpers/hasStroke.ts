import { type Tool } from '../../../tools/tools';

/** Whether the tool draws with a width that can be chosen. */
export function hasStroke(tool: Tool): boolean {
  return ['circle', 'eraser', 'pencil', 'polygon', 'rect', 'star'].includes(
    tool,
  );
}
