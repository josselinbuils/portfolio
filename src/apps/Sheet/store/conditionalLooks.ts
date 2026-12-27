import { COLUMNS_MAX } from '../formulas/addresses';
import { getRuleFormula } from '../formulas/getRuleFormula';
import { moveFormula } from '../formulas/moveFormula';
import { type CellStyle } from '../types/CellStyle';
import {
  type ConditionalFormat,
  type ScalePoint,
} from '../types/ConditionalFormat';
import {
  type CellValue,
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { evaluate, getValue } from './calculator';
import { forEachCell } from './utils/cells';
import { isInRange } from './utils/ranges';

export type ConditionalLook = {
  /** Bar behind the value, whose length is between 0 and 1. */
  bar?: { color: string; length: number };
  hidesValue?: boolean;
  /** Icon at a position of a set, from the lowest values. */
  icon?: { index: number; name: string };
  style?: Partial<CellStyle>;
};

const NO_LOOK: ConditionalLook = {};

/** By sheet, for the values that a workbook has now. */
const caches = new WeakMap<
  Workbook,
  Map<string, Map<number, ConditionalLook>>
>();
const ruleFormulas = new WeakMap<ConditionalFormat, string>();
const sortedNumbers = new WeakMap<Workbook, Map<ConditionalFormat, number[]>>();
const valueCounts = new WeakMap<
  Workbook,
  Map<ConditionalFormat, Map<string, number>>
>();

/** What the conditional formats of a sheet give to a cell. */
export function getConditionalLook(
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): ConditionalLook {
  if (sheet.conditionalFormats.length === 0) {
    return NO_LOOK;
  }
  const cache = getOrCreate(
    getOrCreate(
      caches,
      workbook,
      () => new Map<string, Map<number, ConditionalLook>>(),
    ),
    sheet.id,
    () => new Map<number, ConditionalLook>(),
  );
  const key = position.row * COLUMNS_MAX + position.column;

  return getOrCreate(cache, key, () => {
    let look = NO_LOOK;

    for (const format of sheet.conditionalFormats) {
      const change = format.ranges.some((range) => isInRange(range, position))
        ? applyFormat(workbook, sheet, format, position)
        : undefined;

      if (change) {
        look = {
          ...change,
          ...look,
          style: { ...change.style, ...look.style },
        };
        if (format.stopsNext) {
          break;
        }
      }
    }
    return look;
  });
}

function applyFormat(
  workbook: Workbook,
  sheet: Sheet,
  format: ConditionalFormat,
  position: Position,
): ConditionalLook | undefined {
  const { ranges, rule } = format;

  if (rule.type === 'unknown') {
    return undefined;
  }
  if (
    rule.type === 'comparison' ||
    rule.type === 'formula' ||
    rule.type === 'text'
  ) {
    const formula = getOrCreate(
      ruleFormulas,
      format,
      () => getRuleFormula(format) ?? '',
    );

    return doesApply(formula, sheet, ranges[0], position)
      ? { style: rule.style }
      : undefined;
  }
  const value = getValue(sheet.id, position);

  if (rule.type === 'duplicates') {
    const counts = getOrCreate(
      getOrCreate(
        valueCounts,
        workbook,
        () => new Map<ConditionalFormat, Map<string, number>>(),
      ),
      format,
      () => countValues(sheet, ranges),
    );
    const count = counts.get(getValueKey(value) ?? '') ?? 0;

    return count > 0 && (count === 1) === rule.isUnique
      ? { style: rule.style }
      : undefined;
  }
  if (typeof value !== 'number') {
    return undefined;
  }
  const numbers = getOrCreate(
    getOrCreate(
      sortedNumbers,
      workbook,
      () => new Map<ConditionalFormat, number[]>(),
    ),
    format,
    () => getSortedNumbers(sheet, ranges),
  );
  const getLimit = (point: ScalePoint): number =>
    getPointValue(point, numbers, sheet, position);

  switch (rule.type) {
    case 'colorScale': {
      const points = rule.points.map((point) => ({
        color: point.color,
        value: getLimit(point),
      }));

      return { style: { fill: getScaleColor(points, value) } };
    }
    case 'dataBar': {
      const { color, hidesValue } = rule;
      const min = Math.min(numbers[0], 0);
      const max = Math.max(numbers[numbers.length - 1], 0);
      const length = max > min ? (value - min) / (max - min) : 0;

      return { bar: { color, length }, hidesValue };
    }
    case 'iconSet': {
      const { hidesValue, isReversed, name, points } = rule;
      const place = Math.max(
        points.findLastIndex((point) =>
          point.isExcluded ? value > getLimit(point) : value >= getLimit(point),
        ),
        0,
      );
      const index = isReversed ? points.length - 1 - place : place;

      return { hidesValue, icon: { index, name } };
    }
    case 'rank': {
      const { count, isBottom, isPercent, style } = rule;
      const place = isPercent
        ? Math.max(Math.floor((numbers.length * count) / 100), 1)
        : Math.min(count, numbers.length);
      const isMet = isBottom
        ? value <= numbers[place - 1]
        : value >= numbers[numbers.length - place];

      return isMet ? { style } : undefined;
    }
  }
}

function countValues(
  sheet: Sheet,
  ranges: readonly Range[],
): Map<string, number> {
  const counts = new Map<string, number>();

  forEachValue(sheet, ranges, (value) => {
    const key = getValueKey(value);

    if (key !== undefined) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });
  return counts;
}

function doesApply(
  formula: string,
  { id }: Sheet,
  { left, top }: Range,
  position: Position,
): boolean {
  const value = evaluate(
    moveFormula(formula, {
      columns: position.column - left,
      rows: position.row - top,
    }),
    id,
    position,
  );

  return value === true || (typeof value === 'number' && value !== 0);
}

function forEachValue(
  sheet: Sheet,
  ranges: readonly Range[],
  callback: (value: CellValue | undefined) => void,
): void {
  for (const range of ranges) {
    forEachCell(sheet, range, (_cell, position) =>
      callback(getValue(sheet.id, position)),
    );
  }
}

function getOrCreate<K, V>(
  map: { get: (key: K) => V | undefined; set: (key: K, value: V) => unknown },
  key: K,
  create: () => V,
): V {
  let value = map.get(key);

  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}

function getPointValue(
  { formula, type, value: fixedValue = 0 }: ScalePoint,
  numbers: readonly number[],
  { id }: Sheet,
  position: Position,
): number {
  const value =
    formula === undefined
      ? fixedValue
      : Number(evaluate(formula, id, position));
  const min = numbers[0];
  const max = numbers[numbers.length - 1];

  switch (type) {
    case 'max':
      return max;
    case 'min':
      return min;
    case 'number':
      return value;
    case 'percent':
      return min + ((max - min) * value) / 100;
    case 'percentile': {
      const index = ((numbers.length - 1) * value) / 100;
      const start = numbers[Math.floor(index)];

      return start + (numbers[Math.ceil(index)] - start) * (index % 1);
    }
  }
}

/** Color of a number between the points of a scale. */
function getScaleColor(
  points: readonly { color: string; value: number }[],
  value: number,
): string {
  const next = points.findIndex((point) => point.value >= value);

  if (next <= 0) {
    return points[next < 0 ? points.length - 1 : 0].color;
  }
  const [start, end] = [points[next - 1], points[next]];
  const ratio = (value - start.value) / (end.value - start.value);

  return `#${[1, 3, 5]
    .map((index) => {
      const [first, last] = [start, end].map(({ color }) =>
        Number.parseInt(color.slice(index, index + 2), 16),
      );

      return Math.round(first + (last - first) * ratio)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
}

function getSortedNumbers(sheet: Sheet, ranges: readonly Range[]): number[] {
  const numbers: number[] = [];

  forEachValue(sheet, ranges, (value) => {
    if (typeof value === 'number') {
      numbers.push(value);
    }
  });
  return numbers.sort((first, second) => first - second);
}

/** Same for the texts that only differ by their case, nothing for a blank or an error. */
function getValueKey(value: CellValue | undefined): string | undefined {
  return value === undefined || value === '' || typeof value === 'object'
    ? undefined
    : String(value).toLowerCase();
}
