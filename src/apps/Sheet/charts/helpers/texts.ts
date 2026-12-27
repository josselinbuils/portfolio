import {
  getFont,
  getLineHeight,
  getTextWidth,
  wrapText,
} from '../../store/utils/text';
import { type ChartReader } from '../getReader';
import {
  type Chart,
  type ChartFont,
  type ChartReference,
  type ChartSeries,
  type ChartTitle,
} from '../types';

export type FormatNumber = (value: number, format: string) => string;

export type TextBlock = {
  font: ChartFont;
  height: number;
  lines: readonly string[];
  width: number;
};

type TextOptions = {
  align?: 'center' | 'left' | 'right';
  /** Clockwise around the point, in degrees. */
  angle?: number;
};

const ELLIPSIS = '…';

export function createTextBlock(
  text: string,
  font: ChartFont,
  maxWidth = Infinity,
  maxLines = Infinity,
): TextBlock {
  const canvasFont = getFont(font);
  const measure = (part: string) => getTextWidth(part, canvasFont);
  const wrappedLines =
    maxLines === 1
      ? [text.replaceAll(/\s*\n\s*/g, ' ')]
      : maxWidth === Infinity
        ? text.split('\n')
        : wrapText(text, maxWidth, measure);
  const lines = wrappedLines.slice(0, maxLines).map((line, index) => {
    const isCut = index === maxLines - 1 && wrappedLines.length > maxLines;

    return isCut || measure(line) > maxWidth
      ? cutText(line, maxWidth, measure)
      : line;
  });

  return {
    font,
    height: lines.length * getLineHeight(font),
    lines,
    width: Math.max(...lines.map(measure)),
  };
}

/** Its middle line is at the height of the point. */
export function drawTextBlock(
  context: CanvasRenderingContext2D,
  { font, height, lines }: TextBlock,
  x: number,
  y: number,
  { align = 'center', angle = 0 }: TextOptions = {},
): void {
  const lineHeight = getLineHeight(font);

  context.save();
  context.translate(x, y);
  context.rotate((angle * Math.PI) / 180);
  context.fillStyle = font.color ?? '#000000';
  context.font = getFont(font);
  context.textAlign = align;
  context.textBaseline = 'middle';
  lines.forEach((line, index) => {
    context.fillText(line, 0, (index + 0.5) * lineHeight - height / 2);
  });
  context.restore();
}

/** The name of its series if it is alone and there is no other text. */
export function getChartTitle(
  read: ChartReader,
  { groups, title }: Chart,
): string | undefined {
  const allSeries = groups.flatMap(({ series }) => series);

  return (
    title &&
    getTitleText(
      read,
      title,
      allSeries.length === 1
        ? getSeriesName(read, allSeries[0])
        : 'Chart Title',
    )
  );
}

export function getSeriesName(
  read: ChartReader,
  { index, name }: ChartSeries,
): string {
  return getReferenceText(read, name) || `Series${index + 1}`;
}

export function getTitleText(
  read: ChartReader,
  { text }: ChartTitle,
  defaultText: string,
): string {
  return getReferenceText(read, text) || defaultText;
}

function cutText(
  text: string,
  width: number,
  measure: (text: string) => number,
): string {
  let end = text.length;

  while (end > 0 && measure(text.slice(0, end) + ELLIPSIS) > width) {
    end--;
  }
  return text.slice(0, end).trimEnd() + ELLIPSIS;
}

function getReferenceText(
  read: ChartReader,
  reference: ChartReference | undefined,
): string {
  return read(reference)
    .items.map(({ text }) => text)
    .join(' ')
    .trim();
}
