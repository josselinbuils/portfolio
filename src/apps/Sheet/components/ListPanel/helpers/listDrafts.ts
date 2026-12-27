import { replaceTokens } from '../../../formulas/helpers/replaceTokens';
import { getAreas } from '../../../store/calculator';
import { getActiveSheet } from '../../../store/documentActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { readListTexts, writeListTexts } from '../../../store/utils/listTexts';
import { parseOperand } from '../../../store/utils/operands';
import { getTopLeft } from '../../../store/utils/ranges';
import { type ValidationRule } from '../../../types/Validation';
import { type Range } from '../../../types/Workbook';

/** What the form of a list holds, even for the source that is not chosen. */
export type ListDraft = {
  isStrict: boolean;
  /** Whether the values are written in the list itself. */
  isTyped: boolean;
  /** Cells that have the values. */
  source: string;
  /** One per line. */
  texts: string;
};

/**
 * Undefined while there is no value.
 * @throws when what is typed makes no sense.
 */
export function createListFormula(
  { isTyped, source, texts }: ListDraft,
  ranges: readonly Range[],
): string | undefined {
  if (isTyped) {
    const items = texts
      .split('\n')
      .map((text) => text.trim())
      .filter(Boolean);

    return items.length > 0 ? writeListTexts(items) : undefined;
  }
  if (source.trim() === '') {
    return undefined;
  }
  const state = useSheetStore.getState();
  const sheet = getActiveSheet(state);
  const position = getTopLeft(ranges[0]);
  const formula = fixReferences(
    parseOperand(
      source.replace(/^\s*=?/, '='),
      state.history.present.workbook,
      sheet,
      position,
    ),
  );
  const areas = getAreas(formula, sheet.id, position) ?? [];

  if (areas.length !== 1) {
    throw new Error('Type the address of some cells, such as D1:D9.');
  }
  const [{ range }] = areas;

  if (range.left !== range.right && range.top !== range.bottom) {
    throw new Error('The values have to be in a single row or column.');
  }
  return formula;
}

export function readListDraft(rule: undefined | ValidationRule): ListDraft {
  const [formula = '""'] = rule?.formulas ?? [];
  const texts = readListTexts(formula);

  return {
    isStrict: rule?.isStrict ?? true,
    isTyped: texts !== undefined,
    source: texts ? '' : formula,
    texts: texts?.join('\n') ?? '',
  };
}

/** The same values for all the cells, unless some $ say otherwise. */
function fixReferences(formula: string): string {
  return formula.includes('$')
    ? formula
    : replaceTokens(formula, ({ text, type }) => {
        const start = text.lastIndexOf('!') + 1;

        return type === 'reference'
          ? text.slice(0, start) +
              text.slice(start).replaceAll(/[a-z]+|\d+/gi, '$$$&')
          : undefined;
      });
}
