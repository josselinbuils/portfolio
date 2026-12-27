import { getLineHeight } from '../../store/utils/text';
import { type ChartAxis } from '../types';
import { createTextBlock, type TextBlock } from './texts';

/** Of an axis, once they fit. */
export type AxisLabels = {
  /** Clockwise, in degrees. */
  angle: number;
  blocks: readonly { block: TextBlock; ratio: number }[];
  /** Room that they take beside the axis. */
  size: number;
};

export type LabelSource = {
  count: number;
  getRatio: (index: number) => number;
  getText: (index: number) => string;
};

type LabelRoom = {
  isHorizontal: boolean;
  /** Beside the axis. */
  maxSize: number;
  /** Along the axis, for each label. */
  slotLength: number;
};

const LINES_MAX = 3;
const MARGIN = 6;
const NUMBER = /^[\d\s.,%+-]*$/;
const SLANT = -45;

/** Skips, wraps or turns the labels that have no room, unless the file already tells how. */
export function layoutLabels(
  { count, getRatio, getText }: LabelSource,
  { dateUnit, font, isValue, labelStep = 1, rotation }: ChartAxis,
  { isHorizontal, maxSize, slotLength }: LabelRoom,
): AxisLabels {
  const lineHeight = getLineHeight(font);
  const step = Math.max(labelStep, Math.ceil(lineHeight / slotLength), 1);
  const createBlocks = (blockStep: number, width: number, lines: number) =>
    Array.from({ length: Math.ceil(count / blockStep) }, (_, index) => ({
      block: createTextBlock(getText(index * blockStep), font, width, lines),
      ratio: getRatio(index * blockStep),
    }));
  const room = step * slotLength;

  if (!isHorizontal) {
    const lines = Math.max(Math.floor(room / lineHeight), 1);
    const sideBlocks = createBlocks(step, maxSize, lines);

    return { angle: 0, blocks: sideBlocks, size: getWidest(sideBlocks) };
  }
  const blocks = createBlocks(step, Infinity, 1);
  const widest = getWidest(blocks);
  const isFlat = !rotation && (rotation === 0 || widest + MARGIN <= room);

  if (isFlat) {
    return { angle: 0, blocks, size: lineHeight };
  }
  if (rotation === undefined) {
    if (
      isValue ||
      dateUnit ||
      blocks.every(({ block }) => NUMBER.test(block.lines[0]))
    ) {
      return {
        angle: 0,
        blocks: createBlocks(
          step * Math.ceil((widest + MARGIN) / room),
          Infinity,
          1,
        ),
        size: lineHeight,
      };
    }
    const width = room - MARGIN;
    const wrappedBlocks = createBlocks(step, width, Infinity);

    if (
      wrappedBlocks.every(({ block }) => block.lines.length <= LINES_MAX) &&
      blocks.every(({ block }) =>
        block.lines[0]
          .split(/[\s-]+/)
          .every((word) => createTextBlock(word, font).width <= width),
      )
    ) {
      return {
        angle: 0,
        blocks: wrappedBlocks,
        size: Math.max(...wrappedBlocks.map(({ block }) => block.height)),
      };
    }
  }
  const angle = rotation ?? SLANT;
  const sine = Math.abs(Math.sin((angle * Math.PI) / 180));
  const turnedBlocks = createBlocks(step, maxSize / sine, 1);

  return {
    angle,
    blocks: turnedBlocks,
    size:
      getWidest(turnedBlocks) * sine + lineHeight * Math.sqrt(1 - sine ** 2),
  };
}

function getWidest(blocks: AxisLabels['blocks']): number {
  return Math.max(0, ...blocks.map(({ block }) => block.width));
}
