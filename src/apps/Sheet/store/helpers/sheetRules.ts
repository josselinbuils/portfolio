import {
  updateRuleFormulas,
  updateValidationFormulas,
} from '../../formulas/helpers/updateFormulas';
import { type RangeRule, type RuleUpdater } from '../../types/RangeRule';
import { type Range, type Sheet } from '../../types/Workbook';
import { moveRange } from '../utils/ranges';
import { moveRules, pasteRules, placeRules, takeRules } from './moveRules';

type Distance = { columns: number; rows: number };

/** Conditional formats and validations. */
type SheetRules = Pick<Sheet, 'conditionalFormats' | 'validations'>;

/** Icons that Excel only knows as an extension. */
const EXTENSION_ICONS = ['3Stars', '3Triangles', '5Boxes'];

/** The rules of a sheet once some of its cells are moved in it. */
export function moveSheetRules(
  sheet: Sheet,
  /** The same sheet, whose formulas follow the cells. */
  followingSheet: Sheet,
  range: Range,
  distance: Distance,
): SheetRules {
  return changeRules((getRules, updateRule) =>
    moveRules(
      getRules(sheet),
      getRules(followingSheet),
      range,
      distance,
      updateRule,
    ),
  );
}

/** The rules of a sheet once some cells are copied in it. */
export function pasteSheetRules(
  sheet: Sheet,
  source: Sheet,
  sourceRange: Range,
  { left: column, top: row }: Range,
  /** All that is replaced, where the source is repeated. */
  targets: readonly Range[],
): SheetRules {
  const copied = getCopiedRules(source, sheet);

  return changeRules((getRules, updateRule) =>
    targets.reduce(
      (rules, target) =>
        pasteRules(
          rules,
          getRules(copied),
          { source: sourceRange, start: { column, row }, target },
          updateRule,
        ),
      getRules(sheet),
    ),
  );
}

/** The rules of a sheet once some cells of another one are moved in it. */
export function receiveSheetRules(
  sheet: Sheet,
  source: Sheet,
  sourceRange: Range,
  distance: Distance,
  updateFormula: (formula: string) => string,
): SheetRules {
  const copied = getCopiedRules(source, sheet);

  return changeRules((getRules, updateRule) =>
    placeRules(
      getRules(sheet),
      takeRules(getRules(copied), sourceRange, updateRule).map((item) => {
        const ranges = item.ranges.map((range) => moveRange(range, distance));

        return {
          ranges,
          rule: { ...item, ranges, rule: updateRule(item.rule, updateFormula) },
        };
      }),
      moveRange(sourceRange, distance),
      updateRule,
    ),
  );
}

/** The rules of a sheet without the ones of some cells. */
export function removeSheetRules(sheet: Sheet, range: Range): SheetRules {
  return changeRules((getRules, updateRule) =>
    placeRules(getRules(sheet), [], range, updateRule),
  );
}

/** What a filter does not hide in a range. */
export function splitHiddenRows(
  range: Range,
  isHidden: (row: number) => boolean,
): Range[] {
  const ranges: Range[] = [];
  let { top } = range;

  for (let row = top; row <= range.bottom + 1; row++) {
    if (row > range.bottom || isHidden(row)) {
      if (row > top) {
        ranges.push({ ...range, bottom: row - 1, top });
      }
      top = row + 1;
    }
  }
  return ranges;
}

function changeRules(
  change: <R, T extends RangeRule<R>>(
    getRules: (rules: SheetRules) => readonly T[],
    updateRule: RuleUpdater<R>,
  ) => readonly T[],
): SheetRules {
  return {
    conditionalFormats: change(
      ({ conditionalFormats }) => conditionalFormats,
      updateRuleFormulas,
    ),
    validations: change(
      ({ validations }) => validations,
      updateValidationFormulas,
    ),
  };
}

/** Some kinds of conditional formats can only be written where the file already has them. */
function getCopiedRules(
  { conditionalFormats, validations }: Sheet,
  target: Sheet,
): SheetRules {
  return {
    conditionalFormats: conditionalFormats.filter(
      ({ rule }) =>
        (rule.type !== 'unknown' &&
          !(rule.type === 'iconSet' && EXTENSION_ICONS.includes(rule.name))) ||
        target.conditionalFormats.some((format) => format.rule === rule),
    ),
    validations,
  };
}
