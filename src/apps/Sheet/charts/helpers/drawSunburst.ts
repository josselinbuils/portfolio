import { type Rect } from '../../components/Grid/helpers/view';
import { getLineHeight } from '../../store/utils/text';
import { type Chart, type ChartGroup } from '../types';
import { type TreeNode } from './createTree';
import { type LabelOptions } from './drawLabels';
import { readTree } from './readTree';
import { createTextBlock, drawTextBlock } from './texts';

const BORDER = '#ffffff';
/** Of the center, as a share of the thickness of a ring. */
const HOLE = 0.5;
const PADDING = 3;
const TEXT_WIDTH_MIN = 12;

/** Draws a ring per level of the categories, from the widest one at the center. */
export function drawSunburst(
  context: CanvasRenderingContext2D,
  chart: Chart,
  group: ChartGroup,
  { height, width, x, y }: Rect,
  options: LabelOptions,
): void {
  const { branches, font, getNodeLook } = readTree(chart, group, options);
  const thickness =
    Math.min(height, width) / 2 / (Math.max(1, getDepth(branches)) + HOLE);
  const center = { x: x + width / 2, y: y + height / 2 };

  const drawNodes = (
    nodes: readonly TreeNode[],
    level: number,
    firstAngle: number,
    angle: number,
  ): void => {
    const total = nodes.reduce((sum, { value }) => sum + value, 0);
    const inner = (level + HOLE) * thickness;
    let start = firstAngle;

    for (const node of nodes) {
      const size = (node.value / total) * angle;
      const middle = start + size / 2;
      const distance = inner + thickness / 2;
      const { fill } = getNodeLook(node);

      context.beginPath();
      context.arc(center.x, center.y, inner + thickness, start, start + size);
      context.arc(center.x, center.y, inner, start + size, start, true);
      context.closePath();

      if (fill !== null) {
        context.fillStyle = fill;
        context.fill();
      }
      context.lineWidth = 1;
      context.setLineDash([]);
      context.strokeStyle = BORDER;
      context.stroke();

      if (
        font &&
        size * distance >= getLineHeight(font) &&
        thickness - 2 * PADDING >= TEXT_WIDTH_MIN
      ) {
        drawTextBlock(
          context,
          createTextBlock(node.name, font, thickness - 2 * PADDING, 1),
          center.x + Math.cos(middle) * distance,
          center.y + Math.sin(middle) * distance,
          // Never upside down
          {
            angle:
              (middle * 180) / Math.PI + (Math.cos(middle) < -1e-6 ? 180 : 0),
          },
        );
      }
      drawNodes(node.children, level + 1, start, size);
      start += size;
    }
  };

  drawNodes(branches, 0, -Math.PI / 2, 2 * Math.PI);
}

function getDepth(nodes: readonly TreeNode[]): number {
  return nodes.reduce(
    (depth, { children }) => Math.max(depth, 1 + getDepth(children)),
    0,
  );
}
