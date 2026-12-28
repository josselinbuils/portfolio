import { type Rect } from '../components/Grid/helpers/view';
import { formatValue } from '../formats/formatValue';
import { type Workbook } from '../types/Workbook';
import { getReader } from './getReader';
import { drawAxes, drawGridLines } from './helpers/drawAxes';
import { drawLabels, type LabelOptions } from './helpers/drawLabels';
import { drawMarker } from './helpers/drawMarker';
import { drawPies } from './helpers/drawPies';
import { drawRadar } from './helpers/drawRadar';
import { drawLayerNames, drawWalls } from './helpers/drawRelief';
import { drawSeries } from './helpers/drawSeries';
import { drawShape } from './helpers/drawShape';
import { drawSunburst } from './helpers/drawSunburst';
import { drawSurface } from './helpers/drawSurface';
import { drawTreemap } from './helpers/drawTreemap';
import { drawTrendLines } from './helpers/drawTrendLines';
import {
  layoutLegend,
  LEGEND_KEY,
  type LegendEntry,
} from './helpers/layoutLegend';
import { layoutPlot } from './helpers/layoutPlot';
import { applyStroke } from './helpers/looks';
import {
  createTextBlock,
  drawTextBlock,
  type FormatNumber,
  getChartTitle,
} from './helpers/texts';
import { type Chart, type ChartGroup } from './types';

const BACKGROUND = '#ffffff';
const BORDER = '#868686';
/** Of the kinds that are not drawn between axes. */
const DRAWERS: Partial<Record<ChartGroup['kind'], typeof drawPies>> = {
  doughnut: drawPies,
  pie: drawPies,
  radar: drawRadar,
  sunburst: drawSunburst,
  surface: drawSurface,
  treemap: drawTreemap,
};
const GAP = 8;
const TITLE_LINES_MAX = 3;
const TITLE_WIDTH = 0.9;

/** Draws a chart with the current values of its cells. */
export function drawChart(
  context: CanvasRenderingContext2D,
  chart: Chart,
  workbook: Workbook,
  { height, width, x, y }: Rect,
): void {
  const { groups, legend, title } = chart;
  const { usesDates1904 } = workbook;
  const read = getReader(chart, workbook);
  const size = { height, width };

  const formatNumber: FormatNumber = (value, format) =>
    formatValue(value, format, { usesDates1904 }).text;
  const labelOptions: LabelOptions = { formatNumber, read, size };

  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.translate(x, y);
  drawShape(context, chart, { ...size, x: 0, y: 0 }, BACKGROUND, BORDER);

  const area = {
    height: Math.max(height - 2 * GAP, 1),
    width: Math.max(width - 2 * GAP, 1),
    x: GAP,
    y: GAP,
  };

  const titleText = getChartTitle(read, chart);

  if (title && titleText) {
    const block = createTextBlock(
      titleText,
      title.font,
      width * TITLE_WIDTH,
      TITLE_LINES_MAX,
    );
    const { layout } = title;

    drawTextBlock(
      context,
      block,
      layout ? layout.x * width + block.width / 2 : width / 2,
      layout ? layout.y * height + block.height / 2 : GAP + block.height / 2,
    );
    if (!title.isOverlay) {
      takeRoom(area, 'top', block.height);
    }
  }
  if (legend) {
    const { entries, rect } = layoutLegend(chart, legend, area, labelOptions);

    entries.forEach((entry) => {
      drawLegendEntry(context, entry);
    });
    if (!legend.isOverlay && entries.length > 0) {
      takeRoom(
        area,
        legend.position,
        legend.position === 'left' || legend.position === 'right'
          ? rect.width
          : rect.height,
      );
    }
  }
  const { frames, plot, relief } = layoutPlot(chart, {
    ...labelOptions,
    area,
    usesDates1904,
  });

  if (relief) {
    drawWalls(context, frames, plot, relief);
  } else {
    if (frames.length > 0) {
      drawShape(context, chart.plot, plot, null, null);
    }
    drawGridLines(context, frames, plot);
  }

  const places = frames.flatMap((frame) =>
    frame.groups.map((data) => ({
      group: data.group,
      items: drawSeries(context, chart, frame, data, plot),
    })),
  );

  drawAxes(context, frames, plot, size);

  if (relief) {
    drawLayerNames(context, plot, relief);
  }
  frames.forEach((frame) => {
    drawTrendLines(context, frame, plot, labelOptions);
  });
  places.forEach(({ group, items }) => {
    drawLabels(context, group, items, labelOptions);
  });
  groups.forEach((group) => {
    DRAWERS[group.kind]?.(context, chart, group, plot, labelOptions);
  });
  context.restore();
}

function drawLegendEntry(
  context: CanvasRenderingContext2D,
  { block, hasLine, look, x, y }: LegendEntry,
): void {
  const { gap, line, square } = LEGEND_KEY;

  if (hasLine) {
    if (applyStroke(context, look.stroke)) {
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + line, y);
      context.stroke();
    }
    drawMarker(context, look.marker, { x: x + line / 2, y });
  } else {
    drawShape(
      context,
      look,
      { height: square, width: square, x, y: y - square / 2 },
      null,
      null,
    );
  }
  drawTextBlock(context, block, x + (hasLine ? line : square) + gap, y, {
    align: 'left',
  });
}

/** Leaves the rest of an area to the plot. */
function takeRoom(
  area: Rect,
  side: 'bottom' | 'left' | 'right' | 'top',
  size: number,
): void {
  if (side === 'left' || side === 'right') {
    area.width = Math.max(area.width - size - GAP, 1);
    area.x += side === 'left' ? size + GAP : 0;
  } else {
    area.height = Math.max(area.height - size - GAP, 1);
    area.y += side === 'top' ? size + GAP : 0;
  }
}
