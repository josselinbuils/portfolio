import { type Box } from '../../../../types/Geometry';

/** Something drawn on a page, at the place where it is shown. */
export type PlacedItem = {
  /** For a line, from the top of its letters to the bottom of the lowest ones. */
  box: Box;
  /** Only for an upright text. */
  line?: PlacedLine;
  /** `mark` only goes with what is around it, such as a link on some words. */
  type: 'drawing' | 'mark' | 'text';
};

export type PlacedLine = { baseline: number; size: number; text: string };

/** Of the paragraph that gets longer, on the page. */
export type PlacedParagraph = {
  /** Of its last line. */
  baseline: number;
  /** With the whole width of its lines. */
  box: Box;
  /**
   * More prudent for a text `added` by the app, that can be anywhere, and for a
   * `line` of the file, that can also go on to the right.
   */
  kind?: 'added' | 'line';
  size: number;
  spacing: number;
};

type Range = Pick<Box, 'width' | 'x'>;

const PAGE_NUMBER = /^[\s()–-]*(?:\d+|[ivxlc]+)[\s()–-]*$/iu;

/** These are in points. */
const MAX_ALIGN_ERROR = 3;
const MAX_FOOTER_HEIGHT = 95;
const MAX_MARGIN = 72;
const MAX_THICKNESS = 2.5;
const MIN_MARGIN_GAP = 12;
const TOLERANCE = 1;

/** Compared to the height of the page. */
const MAX_FOOTER_PART = 0.12;

/** These are compared to the size of the letters. */
const MAX_LINE_SPACING = 1.7;
const MAX_OVERLAP = 0.1;
const MAX_SHIFT = 0.35;
const MIN_FOOTER_GAP = 0.75;
const SIZE_TOLERANCE = 0.03;
/** Of something under the last line, that starts above its bottom. */
const MAX_EXCESS = 0.3;
/** Between two paragraphs, on top of the usual space between two lines. */
const MIN_BLOCK_GAP = 0.25;
/** Of the width of all the lines under a text, those of paragraphs. */
const MIN_TEXT_PART = 0.6;
/** Shorter lines are rather the ones of a list or of a table. */
const MIN_WIDTH = 8;
/** Of a list, when it is a text of its own. */
const MARKER = /^(?:[^\p{L}\d]|\(?[\p{L}\d]{1,3}[.)]+)$/u;
/** Between a label and what is written next to it. */
const MAX_LABEL_GAP = 3;

/** Such as on a map, that would take too long. */
const MAX_THINGS = 5000;
/** Of long lines that follow each other, for a text on its own. */
const MIN_COLUMN_LINES = 3;
/** Of a drawing, compared to what it is aligned with. */
const MAX_ALIGNED_HEIGHT = 2;
/** Part of the lines at the side that are next to a line that moves. */
const MIN_ALIGNED_PART = 0.8;
/** Same, for the starts of the paragraphs when the next one is aligned. */
const MIN_ALIGNED_STARTS_PART = 0.5;
/** Of an empty part of the page that can get smaller, compared to the space between two lines. */
const MIN_BLANK = 2.5;

/**
 * What comes after a paragraph in its column, with how far each thing can go
 * down. Nothing when the page is not simple enough for it to move safely.
 */
export function findFollowing<Item extends PlacedItem>(
  paragraph: PlacedParagraph,
  items: Item[],
  page: Box,
): Map<Item, number> | undefined {
  const { baseline, box, kind, size, spacing } = paragraph;
  const bottom = getBottom(box);
  const things = items.filter(({ type }) => type !== 'mark');
  const isUnder = (item: PlacedItem) =>
    item.box.y >= baseline - MAX_OVERLAP * size &&
    // A line of the same text that is only a bit lower
    (!item.line || item.line.baseline > baseline + size / 2);
  const crossing = things.filter(
    (item) =>
      !isUnder(item) &&
      item.box.y < bottom &&
      getBottom(item.box) > bottom + MAX_EXCESS * size,
  );
  const frames = crossing.filter(
    (item) => item.type === 'drawing' && isInside(box, item.box),
  );
  const obstacles = crossing.filter((item) => !frames.includes(item));
  const frame = frames
    .map((item) => item.box)
    .filter((other) => getBottom(other) < page.height - TOLERANCE)
    .toSorted((a, b) => a.width * a.height - b.width * b.height)
    .at(0);

  if (things.length > MAX_THINGS) {
    return undefined;
  }
  const under = things
    .filter((item) => isUnder(item) && (!frame || isTouching(item.box, frame)))
    .toSorted((a, b) => a.box.y - b.box.y);

  if (
    obstacles.some((item) => isOver(item.box, box)) ||
    (frame && under.some((item) => !isInside(item.box, frame)))
  ) {
    return undefined;
  }
  const footer = findFooter(under, paragraph, page);
  const others = things.filter((item) => !frames.includes(item));

  if (kind && !isAlone(paragraph, others, page)) {
    return undefined;
  }
  const moved = findMoved(
    paragraph,
    under.filter((item) => !footer.includes(item)),
    others,
    obstacles,
  );

  if (kind && moved && !isInText(paragraph, moved, others)) {
    return undefined;
  }
  const limit = Math.min(
    frame
      ? getBottom(frame) - size / 2
      : page.height - (footer.length > 0 ? 0 : getMargin(others)),
    ...footer.map((item) => item.box.y - size),
  );
  const rooms = moved && getRooms(moved, limit, spacing);

  if (kind === 'line' && rooms) {
    const nextBox = { ...box, height: box.height + spacing };
    const isBlocked = things.some(
      (item) =>
        !rooms.get(item) &&
        isTouching(item.box, nextBox) &&
        !isInside(nextBox, item.box),
    );

    if (isBlocked || (rooms.size === 0 && limit - bottom < spacing)) {
      return undefined;
    }
  }
  if (rooms) {
    addMarks(rooms, paragraph, items, others);
  }
  return rooms;
}

/** Each mark goes with the thing that it covers the most, or that is the nearest. */
function addMarks<Item extends PlacedItem>(
  rooms: Map<Item, number>,
  { baseline, box }: PlacedParagraph,
  items: Item[],
  things: Item[],
): void {
  for (const mark of items) {
    if (mark.type !== 'mark' || getMiddle(mark.box) <= baseline) {
      continue;
    }
    const getDistance = (other: Box) => {
      const dx = Math.max(
        other.x - getEnd(mark.box),
        mark.box.x - getEnd(other),
      );
      const dy = Math.max(
        other.y - getBottom(mark.box),
        mark.box.y - getBottom(other),
      );

      return dx < 0 && dy < 0
        ? -(dx * dy)
        : Math.hypot(Math.max(0, dx), Math.max(0, dy));
    };
    let nearest: Item | undefined;
    let distance = getDistance(box);

    for (const thing of things) {
      const other = getDistance(thing.box);

      if (other < distance) {
        distance = other;
        nearest = thing;
      }
    }
    const room = nearest && rooms.get(nearest);

    if (room !== undefined) {
      rooms.set(mark, room);
    }
  }
}

/** Whether a text goes on from a line to one that is under it. */
function canFollow(upper: PlacedLine, lower: PlacedLine): boolean {
  const spacing = (lower.baseline - upper.baseline) / upper.size;

  return (
    spacing > 0.5 &&
    spacing <= MAX_LINE_SPACING &&
    Math.abs(lower.size / upper.size - 1) <= SIZE_TOLERANCE
  );
}

/** The lines of the texts that are long enough to be on their own. */
function findColumn(
  items: PlacedItem[],
  minLines = MIN_COLUMN_LINES,
): PlacedItem[] {
  const lines = items
    .filter(({ box, line }) => line && box.width >= MIN_WIDTH * line.size)
    .toSorted((a, b) => a.box.y - b.box.y);
  /** With the lines above that it follows. */
  const chains = new Map<PlacedItem, PlacedItem[]>();

  for (const item of lines) {
    const previous = lines.findLast(
      (other) =>
        isOver(other.box, item.box) && canFollow(other.line!, item.line!),
    );
    const above = (previous && chains.get(previous)) ?? [];

    chains.set(item, [...above.slice(1 - minLines), item]);
  }
  return [...chains.values()]
    .filter((chain) => chain.length >= minLines)
    .flat();
}

/** What is at the bottom of the page, apart from the text above it. */
function findFooter<Item extends PlacedItem>(
  under: Item[],
  { size }: PlacedParagraph,
  page: Box,
): Item[] {
  const top =
    page.height - Math.min(page.height * MAX_FOOTER_PART, MAX_FOOTER_HEIGHT);
  const lastLine = under.findLast((item) => item.line)?.line;
  const first = under.find(
    ({ box, line }) =>
      // The number of the page can be higher, or right under its text
      (line === lastLine && line && PAGE_NUMBER.test(line.text)) ||
      (box.y >= top &&
        !under.some(
          (other) =>
            other.box.y < box.y - TOLERANCE &&
            isOver(other.box, box) &&
            box.y - getBottom(other.box) <
              MIN_FOOTER_GAP * (line?.size ?? size),
        )),
  );

  return first
    ? under.filter((item) => getMiddle(item.box) >= first.box.y)
    : [];
}

function findMoved<Item extends PlacedItem>(
  paragraph: PlacedParagraph,
  under: Item[],
  things: Item[],
  obstacles: Item[],
): Item[] | undefined {
  const { baseline, box, size } = paragraph;
  const movable = new Set(under);
  let range: Range = box;

  for (;;) {
    const moved = sweep(under, range);
    const movedItems = new Set(moved);
    const bottom = Math.max(...moved.map((item) => getBottom(item.box)));
    const added: Item[] = [];

    // Such as a watermark, unlike the title of an axis
    if (
      moved.some(
        (item) =>
          isTurned(item) &&
          things.some((other) => other.line && isTouching(other.box, item.box)),
      )
    ) {
      return undefined;
    }
    /** Such as a turned text, or a logo at a distance. */
    const isInMargin = (item: Item) =>
      !item.line &&
      item.box.width <= MAX_MARGIN &&
      (isTurned(item) ||
        item.box.x > getEnd(range) + MIN_MARGIN_GAP ||
        getEnd(item.box) < range.x - MIN_MARGIN_GAP) &&
      !isAligned([item], moved, 1) &&
      !things.some((other) => other.line && isOver(other.box, item.box));

    for (const isLeft of [true, false]) {
      const beside = things.filter((item) =>
        isLeft
          ? getEnd(item.box) <= box.x + TOLERANCE
          : item.box.x >= getEnd(box) - TOLERANCE,
      );
      const column = findColumn(beside);
      const edge = isLeft
        ? Math.max(...column.map((item) => getEnd(item.box)))
        : Math.min(...column.map((item) => item.box.x));
      const isInColumn = (item: Item) =>
        isLeft
          ? item.box.x < edge - TOLERANCE
          : getEnd(item.box) > edge + TOLERANCE;
      const lower = beside.filter(
        (item) =>
          movable.has(item) &&
          item.box.y < bottom &&
          !movedItems.has(item) &&
          !isInMargin(item),
      );
      const lowerItems = new Set(lower);
      const near = lower.filter((item) => !isInColumn(item));
      const isAcross = obstacles.some(
        (item) =>
          beside.includes(item) &&
          !isInColumn(item) &&
          !isInMargin(item) &&
          (item.box.width <= MAX_THICKNESS
            ? !isSeparator(item, bottom, things)
            : // Such as a text that goes around a picture
              moved.some((other) => isOver(other.box, item.box))),
      );
      const isGoingOn = beside.some(
        ({ box: upperBox, line: upper }) =>
          upper &&
          upper.baseline <= baseline + size / 2 &&
          near.some(
            ({ box: lowerBox, line }) =>
              line && isOver(upperBox, lowerBox) && canFollow(upper, line),
          ),
      );

      if (
        isAcross ||
        isGoingOn ||
        (near.length > 0 && !isAligned(near, moved, MIN_ALIGNED_PART)) ||
        isTable(
          findStarts(moved, paragraph),
          findStarts(beside, paragraph).filter(
            (item) => lowerItems.has(item) && isInColumn(item),
          ),
        )
      ) {
        return undefined;
      }
      added.push(...near);
    }
    if (added.length === 0) {
      return moved;
    }
    range = merge(
      range,
      // Even the thinnest one is then over the range
      ...added.map((item) => ({
        width: item.box.width + 4 * TOLERANCE,
        x: item.box.x - 2 * TOLERANCE,
      })),
    );
  }
}

/** The lines that do not follow another one, and what is not a text. */
function findStarts<Item extends PlacedItem>(
  items: Item[],
  { box, size, spacing }: PlacedParagraph,
): Item[] {
  const maxGap = spacing - size + MIN_BLOCK_GAP * size;
  const boxes = [box, ...items.map((item) => item.box)];

  return items.filter(
    (item) =>
      !boxes.some((other) => {
        const gap = item.box.y - getBottom(other);
        return (
          other !== item.box &&
          other.y < item.box.y &&
          gap < maxGap &&
          isOver(other, item.box)
        );
      }),
  );
}

/** The one of the texts at the top or on the left, that the bottom of the page is likely to have too. */
function getMargin(items: PlacedItem[]): number {
  const boxes = items.filter(({ line }) => line).map(({ box }) => box);

  return Math.max(
    0,
    Math.min(
      MAX_MARGIN,
      ...boxes.map(({ x }) => x),
      ...boxes.map(({ y }) => y),
    ),
  );
}

/** What is under a large blank stays when it can no longer go down, as long as the blank is large enough. */
function getRooms<Item extends PlacedItem>(
  moved: Item[],
  limit: number,
  spacing: number,
): Map<Item, number> {
  const groups: { bottom: number; items: Item[]; top: number }[] = [];

  for (const item of moved) {
    const group = groups.at(-1);
    const bottom = getBottom(item.box);

    if (group && item.box.y - group.bottom < MIN_BLANK * spacing) {
      group.items.push(item);
      group.bottom = Math.max(group.bottom, bottom);
    } else {
      groups.push({ bottom, items: [item], top: item.box.y });
    }
  }
  const rooms = new Map<Item, number>();
  let room = 0;

  groups.toReversed().forEach(({ bottom, items }, index) => {
    const next = groups.at(-index);
    const added =
      index > 0 && next ? next.top - bottom - spacing : limit - bottom;

    room += Math.floor(Math.max(0, added + TOLERANCE / 2) / spacing) * spacing;
    items.forEach((item) => rooms.set(item, room));
  });
  return rooms;
}

/** Whether each one has something at the same height among the others. */
function isAligned(
  items: PlacedItem[],
  others: PlacedItem[],
  minPart: number,
): boolean {
  const alignedItems = items.filter(({ box, line }) =>
    others.some((other) =>
      line && other.line
        ? Math.abs(other.line.baseline - line.baseline) < MAX_SHIFT * line.size
        : Math.abs(getMiddle(other.box) - getMiddle(box)) < MAX_ALIGN_ERROR &&
          box.height <= MAX_ALIGNED_HEIGHT * other.box.height + TOLERANCE,
    ),
  );

  return items.length > 0 && alignedItems.length >= items.length * minPart;
}

/** Whether nothing is behind it nor right next to it, except another column or the marker of a list. */
function isAlone(
  { box, kind, size }: PlacedParagraph,
  things: PlacedItem[],
  page: Box,
): boolean {
  const gap = MAX_LABEL_GAP * size;
  const near = { ...box, width: box.width + 2 * gap, x: box.x - gap };
  const isBeside = (item: PlacedItem) =>
    isTouching(item.box, near) ||
    // Such as in a table
    (kind === 'line' &&
      item.line &&
      isTouching(item.box, { ...box, width: page.width, x: page.x }));
  const columns = [
    things.filter((item) => getEnd(item.box) <= box.x + TOLERANCE),
    things.filter((item) => item.box.x >= getEnd(box) - TOLERANCE),
  ].flatMap(findColumn);

  const isMarker = ({ box: { x }, line }: PlacedItem) =>
    kind === 'line' && x < box.x && line && MARKER.test(line.text);

  return things.every(
    (item) => !isBeside(item) || columns.includes(item) || isMarker(item),
  );
}

function isInside(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x - TOLERANCE &&
    inner.y >= outer.y - TOLERANCE &&
    getEnd(inner) <= getEnd(outer) + TOLERANCE &&
    getBottom(inner) <= getBottom(outer) + TOLERANCE
  );
}

/** Whether it is above a text rather than a form or a table, and under another line for a text that was added. */
function isInText(
  { box, kind }: PlacedParagraph,
  moved: PlacedItem[],
  things: PlacedItem[],
): boolean {
  const lines = moved.filter((item) => item.line);
  const column = findColumn(lines, 2);
  const getWidth = (items: PlacedItem[]) =>
    items.reduce((sum, item) => sum + item.box.width, 0);

  return (
    getWidth(lines.filter((item) => column.includes(item))) >=
      getWidth(lines) * MIN_TEXT_PART &&
    (kind === 'line' ||
      things.some(
        (item) => item.line && item.box.y < box.y && isOver(item.box, box),
      ))
  );
}

/** Whether something would touch the other one by going up or down. */
function isOver(a: Range, b: Range): boolean {
  return a.x < getEnd(b) - TOLERANCE && b.x < getEnd(a) - TOLERANCE;
}

/** Whether it is a line between two columns, and not the one of a table. */
function isSeparator(
  { box }: PlacedItem,
  bottom: number,
  things: PlacedItem[],
): boolean {
  return (
    box.width <= MAX_THICKNESS &&
    getBottom(box) >= bottom - TOLERANCE &&
    !things.some(
      (other) =>
        other.type === 'drawing' &&
        other.box !== box &&
        other.box.height <= MAX_THICKNESS &&
        other.box.y > box.y + TOLERANCE &&
        getBottom(other.box) < getBottom(box) - TOLERANCE &&
        other.box.x <= getEnd(box) + TOLERANCE &&
        getEnd(other.box) >= box.x - TOLERANCE,
    )
  );
}

/** Whether two texts often start again together, all the more under the paragraph. */
function isTable(starts: PlacedItem[], others: PlacedItem[]): boolean {
  return (
    isAligned(others, starts, MIN_ALIGNED_PART) ||
    (isAligned(starts.slice(0, 1), others, 1) &&
      isAligned(starts, others, MIN_ALIGNED_STARTS_PART) &&
      isAligned(others, starts, MIN_ALIGNED_STARTS_PART))
  );
}

function isTouching(a: Box, b: Box): boolean {
  return (
    isOver(a, b) &&
    a.y < getBottom(b) - TOLERANCE &&
    b.y < getBottom(a) - TOLERANCE
  );
}

function isTurned({ line, type }: PlacedItem): boolean {
  return type === 'text' && !line;
}

function merge(...ranges: Range[]): Range {
  const x = Math.min(...ranges.map((range) => range.x));

  return { width: Math.max(...ranges.map(getEnd)) - x, x };
}

/** What is in the way of what goes down, from the top. */
function sweep<Item extends PlacedItem>(items: Item[], range: Range): Item[] {
  const moved: Item[] = [];
  let current = range;

  for (const item of items) {
    if (isOver(item.box, current)) {
      moved.push(item);
      current = merge(current, item.box);
    }
  }
  return moved;
}

const getBottom = ({ height, y }: Box): number => y + height;
const getEnd = ({ width, x }: Range): number => x + width;
const getMiddle = ({ height, y }: Box): number => y + height / 2;
