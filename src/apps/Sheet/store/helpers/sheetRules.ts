import { updateRuleFormulas } from '../../formulas/helpers/updateFormulas';
import { type ConditionalFormat } from '../../types/ConditionalFormat';
import { type Range, type Sheet } from '../../types/Workbook';
import { moveRange } from '../utils/ranges';
import { moveRules, pasteRules, placeRules, takeRules } from './moveRules';

type SheetRules = Pick<Sheet, 'conditionalFormats'>;

/** Icons that Excel only knows as an extension. */
const EXTENSION_ICONS = ['3Stars', '3Triangles', '5Boxes'];

/** The rules of a sheet once some of its cells are moved in it. */
export function moveSheetRules(
  sheet: Sheet,
  /** The same sheet, whose formulas follow the cells. */
  followingSheet: Sheet,
  range: Range,
  distance: { columns: number; rows: number },
): SheetRules {
  return {
    conditionalFormats: moveRules(
      sheet.conditionalFormats,
      followingSheet.conditionalFormats,
      range,
      distance,
      updateRuleFormulas,
    ),
  };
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
  return targets.reduce<SheetRules>(
    ({ conditionalFormats }, target) => ({
      conditionalFormats: pasteRules(
        conditionalFormats,
        getCopiedFormats(source, sheet),
        { source: sourceRange, start: { column, row }, target },
        updateRuleFormulas,
      ),
    }),
    sheet,
  );
}

/** The rules of a sheet once some cells of another one are moved in it. */
export function receiveSheetRules(
  sheet: Sheet,
  source: Sheet,
  sourceRange: Range,
  distance: { columns: number; rows: number },
  updateFormula: (formula: string) => string,
): SheetRules {
  return {
    conditionalFormats: placeRules(
      sheet.conditionalFormats,
      takeRules(
        getCopiedFormats(source, sheet),
        sourceRange,
        updateRuleFormulas,
      ).map((format) => {
        const ranges = format.ranges.map((range) => moveRange(range, distance));

        return {
          ranges,
          rule: {
            ...format,
            ranges,
            rule: updateRuleFormulas(format.rule, updateFormula),
          },
        };
      }),
      moveRange(sourceRange, distance),
      updateRuleFormulas,
    ),
  };
}

/** The rules of a sheet without the ones of some cells. */
export function removeSheetRules(sheet: Sheet, range: Range): SheetRules {
  return {
    conditionalFormats: placeRules(
      sheet.conditionalFormats,
      [],
      range,
      updateRuleFormulas,
    ),
  };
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

/** Some kinds can only be written where the file already has them. */
function getCopiedFormats(source: Sheet, target: Sheet): ConditionalFormat[] {
  return source.conditionalFormats.filter(
    ({ rule }) =>
      (rule.type !== 'unknown' &&
        !(rule.type === 'iconSet' && EXTENSION_ICONS.includes(rule.name))) ||
      target.conditionalFormats.some((format) => format.rule === rule),
  );
}
