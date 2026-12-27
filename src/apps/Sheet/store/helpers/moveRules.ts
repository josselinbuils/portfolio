import { moveFormula } from '../../formulas/moveFormula';
import { type RangeRule } from '../../types/RangeRule';
import { type Position, type Range } from '../../types/Workbook';
import {
  containsRange,
  intersectRanges,
  intersects,
  joinRanges,
  moveRange,
} from '../utils/ranges';

/** Changes the formulas of a rule. */
export type RuleUpdater<T> = (
  rule: T,
  update: (formula: string) => string,
) => T;

type Distance = { columns: number; rows: number };

type Pasting = {
  source: Range;
  /** Where the first cell of the source goes. */
  start: Position;
  /** All that is replaced, where the source is repeated. */
  target: Range;
};

/** What the rules of a sheet become once some of its cells are moved in it. */
export function moveRules<R, T extends RangeRule<R>>(
  rules: readonly T[],
  /** The same ones, whose formulas follow the cells. */
  followingRules: readonly T[],
  source: Range,
  distance: Distance,
  updateRule: RuleUpdater<R>,
): T[] {
  const target = moveRange(source, distance);

  return rules.flatMap((rule, index) => {
    const { ranges } = rule;

    if (ranges.every((range) => containsRange(source, range))) {
      return {
        ...followingRules[index],
        ranges: ranges.map((range) => moveRange(range, distance)),
      };
    }
    if (
      !ranges.some(
        (range) => intersects(range, source) || intersects(range, target),
      )
    ) {
      return followingRules[index];
    }
    return setRanges(
      rule,
      [
        ...ranges
          .flatMap((range) => subtractRange(range, source))
          .flatMap((range) => subtractRange(range, target)),
        ...ranges.flatMap((range) => {
          const part = intersectRanges(range, source);

          return part ? moveRange(part, distance) : [];
        }),
      ],
      updateRule,
    );
  });
}

/** What the rules of a sheet become once some cells are copied in it, with the ones that they had. */
export function pasteRules<R, T extends RangeRule<R>>(
  rules: readonly T[],
  sourceRules: readonly T[],
  pasting: Pasting,
  updateRule: RuleUpdater<R>,
): readonly T[] {
  return placeRules(
    rules,
    sourceRules.map((rule) => ({
      ranges: rule.ranges.flatMap((range) => {
        const part = intersectRanges(range, pasting.source);

        return part ? repeatRange(part, pasting) : [];
      }),
      rule,
    })),
    pasting.target,
    updateRule,
  );
}

/** Replaces the rules of some cells by other ones, that join the same ones around. */
export function placeRules<R, T extends RangeRule<R>>(
  rules: readonly T[],
  placedRules: readonly { ranges: readonly Range[]; rule: T }[],
  target: Range,
  updateRule: RuleUpdater<R>,
): readonly T[] {
  const placedRanges = new Map(
    placedRules.map(({ ranges, rule }) => [rule.rule, ranges]),
  );
  const newRules = rules.flatMap((rule) => {
    const newRanges = placedRanges.get(rule.rule) ?? [];
    placedRanges.delete(rule.rule);

    return newRanges.length > 0 ||
      rule.ranges.some((range) => intersects(range, target))
      ? setRanges(
          rule,
          [
            ...rule.ranges.flatMap((range) => subtractRange(range, target)),
            ...newRanges,
          ],
          updateRule,
        )
      : rule;
  });
  const addedRules = placedRules
    .filter(({ rule }) => placedRanges.has(rule.rule))
    .flatMap(({ ranges, rule }) =>
      setRanges({ ...rule, origin: undefined }, ranges, updateRule),
    );

  return addedRules.length === 0 &&
    newRules.length === rules.length &&
    newRules.every((rule, index) => rule === rules[index])
    ? rules
    : [...newRules, ...addedRules];
}

/** The rules of some cells, without the other cells that they had. */
export function takeRules<R, T extends RangeRule<R>>(
  rules: readonly T[],
  source: Range,
  updateRule: RuleUpdater<R>,
): T[] {
  return rules.flatMap((rule) =>
    setRanges(
      rule,
      rule.ranges.flatMap((range) => intersectRanges(range, source) ?? []),
      updateRule,
    ),
  );
}

function canJoin(range: Range, other: Range): boolean {
  const isInLine =
    range.left === other.left && range.right === other.right
      ? range.top <= other.bottom + 1 && range.bottom >= other.top - 1
      : range.top === other.top &&
        range.bottom === other.bottom &&
        range.left <= other.right + 1 &&
        range.right >= other.left - 1;

  return isInLine || containsRange(range, other) || containsRange(other, range);
}

/** With as few ranges as possible. */
function joinTouching(ranges: readonly Range[]): Range[] {
  const joinedRanges: Range[] = [];

  for (const range of ranges) {
    let joined = range;
    let place = joinedRanges.length;

    for (;;) {
      const index = joinedRanges.findIndex((other) => canJoin(other, joined));

      if (index === -1) {
        break;
      }
      joined = joinRanges(joinedRanges.splice(index, 1)[0], joined);
      place = Math.min(place, index);
    }
    joinedRanges.splice(place, 0, joined);
  }
  return joinedRanges;
}

/** All the copies of a part of the source. */
function repeatRange(part: Range, { source, start, target }: Pasting): Range[] {
  const rows = repeatSpan(
    [part.top, part.bottom],
    [source.top, source.bottom],
    start.row,
    [target.top, target.bottom],
  );

  return repeatSpan(
    [part.left, part.right],
    [source.left, source.right],
    start.column,
    [target.left, target.right],
  ).flatMap(([left, right]) =>
    rows.map(([top, bottom]) => ({ bottom, left, right, top })),
  );
}

function repeatSpan(
  [first, last]: [number, number],
  [sourceFirst, sourceLast]: [number, number],
  start: number,
  [targetFirst, targetLast]: [number, number],
): [number, number][] {
  if (first === sourceFirst && last === sourceLast) {
    return [[targetFirst, targetLast]];
  }
  const size = sourceLast - sourceFirst + 1;
  const spans: [number, number][] = [];

  for (
    let place = start + Math.floor((targetFirst - start) / size) * size;
    place <= targetLast;
    place += size
  ) {
    const spanFirst = Math.max(place + first - sourceFirst, targetFirst);
    const spanLast = Math.min(place + last - sourceFirst, targetLast);

    if (spanFirst <= spanLast) {
      spans.push([spanFirst, spanLast]);
    }
  }
  return spans;
}

/** The formulas are written for the first cell. Gives nothing for a rule that has no cell left. */
function setRanges<R, T extends RangeRule<R>>(
  item: T,
  ranges: readonly Range[],
  updateRule: RuleUpdater<R>,
): T[] {
  const newRanges = joinTouching(ranges);

  if (newRanges.length === 0) {
    return [];
  }
  if (JSON.stringify(newRanges) === JSON.stringify(item.ranges)) {
    return [item];
  }
  const [{ left, top }] = item.ranges;
  const distance = {
    columns: newRanges[0].left - left,
    rows: newRanges[0].top - top,
  };

  return [
    {
      ...item,
      ranges: newRanges,
      rule: updateRule(item.rule, (formula) => moveFormula(formula, distance)),
    },
  ];
}

/** What is left of a range without another one. */
function subtractRange(range: Range, hole: Range): Range[] {
  if (!intersects(range, hole)) {
    return [range];
  }
  const top = Math.max(range.top, hole.top);
  const bottom = Math.min(range.bottom, hole.bottom);

  return [
    { ...range, bottom: hole.top - 1 },
    { ...range, bottom, right: hole.left - 1, top },
    { ...range, bottom, left: hole.right + 1, top },
    { ...range, top: hole.bottom + 1 },
  ].filter((part) => part.top <= part.bottom && part.left <= part.right);
}
