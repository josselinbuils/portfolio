import { moveRange } from './changes';
import { getRangeAddress, parseRanges } from './ranges';
import { type SheetUpdates, updateFormula } from './updateFormula';
import { editXml, findAll, parseXml, updateTag, updateText } from './xml';

const FORMULA_ATTRIBUTES =
  /(\s(?:fmlaLink|fmlaRange|fmlaTxbx|linkedCell|listFillRange|textlink)=")([^"]+)/g;
const FORMULA_ELEMENTS =
  /(<(?:\w+:)?(?:FmlaLink|FmlaRange|FmlaTxbx|f|sqref)(?:\s[^>]*)?>)([^<]+)/g;

/** References to the sheets in a chart, a drawing, a control or the source of a pivot table. */
export function updateReferences(
  source: string,
  updates: SheetUpdates,
): string {
  // They always name the sheet.
  const update = (_: string, start: string, content: string): string =>
    start + updateText(content, (formula) => updateFormula(formula, updates));

  const newSource = source
    .replace(FORMULA_ELEMENTS, update)
    .replace(FORMULA_ATTRIBUTES, update);

  return newSource.includes('worksheetSource')
    ? updatePivotSource(newSource, updates)
    : newSource;
}

function updatePivotSource(source: string, updates: SheetUpdates): string {
  return editXml(
    source,
    findAll(parseXml(source), 'worksheetSource').flatMap((node) => {
      const { attributes } = node;
      const update = updates.get(attributes.get('sheet')?.toLowerCase() ?? '');
      const range = parseRanges(attributes.get('ref')).at(0);
      const newRange = range && update && moveRange(range, update.changes);

      return update?.name === undefined
        ? []
        : [
            updateTag(node, [
              ['sheet', update.name],
              [
                'ref',
                newRange ? getRangeAddress(newRange) : attributes.get('ref'),
              ],
            ]),
          ];
    }),
  );
}
