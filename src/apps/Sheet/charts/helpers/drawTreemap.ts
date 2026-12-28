import { type Rect } from '../../components/Grid/helpers/view';
import { getLineHeight } from '../../store/utils/text';
import { type Chart, type ChartFont, type ChartGroup } from '../types';
import { type TreeNode } from './createTree';
import { type LabelOptions } from './drawLabels';
import { readTree } from './readTree';
import { squarify } from './squarify';
import { createTextBlock, drawTextBlock, type TextBlock } from './texts';

const BORDER = '#ffffff';
/** Between the branches, then between what they hold. */
const BORDER_WIDTHS = [3, 1.5, 1];
const PADDING = 4;
const TEXT_WIDTH_MIN = 12;

/** Draws a tile per value, together with the ones of the same branch. */
export function drawTreemap(
  context: CanvasRenderingContext2D,
  chart: Chart,
  group: ChartGroup,
  plot: Rect,
  options: LabelOptions,
): void {
  const { branches, font, getNodeLook, getNodeText } = readTree(
    chart,
    group,
    options,
  );
  const hasNames =
    font !== undefined &&
    group.parentLabels !== 'none' &&
    branches.some(({ children }) => children.length > 0);
  const nameHeight = hasNames ? getLineHeight(font) + PADDING : 0;

  const fillTile = (node: TreeNode, { height, width, x, y }: Rect): void => {
    const { fill } = getNodeLook(node);

    if (fill !== null) {
      context.fillStyle = fill;
      context.fillRect(x, y, width, height);
    }
  };
  const drawTile = (
    node: TreeNode,
    rect: Rect,
    level: number,
    /** Taken by the name of the branch over its first tile. */
    margin: number,
  ): void => {
    if (node.children.length > 0) {
      squarify(
        node.children.map(({ value }) => value),
        rect,
      ).forEach((childRect, rank) => {
        drawTile(
          node.children[rank],
          childRect,
          level + 1,
          rank === 0 ? margin : 0,
        );
      });
    } else {
      fillTile(node, rect);

      if (font) {
        drawTileText(context, getNodeText(node), font, rect, margin);
      }
    }
    context.lineWidth = BORDER_WIDTHS[level] ?? 1;
    context.setLineDash([]);
    context.strokeStyle = BORDER;
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);
  };

  squarify(
    branches.map(({ value }) => value),
    plot,
  ).forEach((rect, rank) => {
    const branch = branches[rank];
    const isBanner =
      group.parentLabels === 'banner' && rect.height > 2 * nameHeight;

    if (isBanner) {
      fillTile(branch, rect);
    }
    drawTile(
      branch,
      isBanner
        ? {
            ...rect,
            height: rect.height - nameHeight,
            y: rect.y + nameHeight,
          }
        : rect,
      0,
      isBanner || branch.children.length === 0 ? 0 : nameHeight,
    );
    if (hasNames && branch.children.length > 0) {
      drawTileText(context, branch.name, { ...font, isBold: true }, rect, 0, 1);
    }
  });
}

/** From the corner at the top left, if there is room. */
function drawTileText(
  context: CanvasRenderingContext2D,
  text: string,
  font: ChartFont,
  { height, width, x, y }: Rect,
  margin: number,
  linesMax = Infinity,
): void {
  const room = width - 2 * PADDING;
  const lineCount = Math.floor(
    (height - margin - PADDING) / getLineHeight(font),
  );

  if (!text || lineCount < 1 || room < TEXT_WIDTH_MIN) {
    return;
  }
  const longestWord = createTextBlock(text.replaceAll(/\s+/g, '\n'), font);
  const block: TextBlock = createTextBlock(
    text,
    font,
    room,
    // A word is cut instead of going on under itself
    longestWord.width > room ? 1 : Math.min(lineCount, linesMax),
  );

  drawTextBlock(
    context,
    block,
    x + PADDING,
    y + margin + PADDING / 2 + block.height / 2,
    { align: 'left' },
  );
}
