import { type Validation, type ValidationRule } from '../../types/Validation';
import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { readFormula, writeFormula } from './fileFormulas';
import { getFormulaNodes, getValidationNodes } from './readValidations';
import { findOrigins, getNodeRanges, setText, toSqref } from './ruleNodes';
import { type RowsWriting } from './writeRows';
import {
  encodeText,
  findChild,
  getText,
  serialize,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from './xml';

/** The validations that did not change stay as they were written, and the ones that are gone are added to `removedNodes`. */
export function writeValidations(
  root: XmlNode,
  { changes, oldSheet, sheet }: RowsWriting,
  removedNodes: Set<XmlNode>,
): XmlEdit[] {
  const name = 'dataValidations';
  const origins = findOrigins(
    getValidationNodes(root),
    oldSheet.validations,
    changes,
  );
  const goneNodes = new Set(origins.values());
  const edits: XmlEdit[] = [];
  const newNodes: string[] = [];

  for (const validation of sheet.validations) {
    const node = origins.get(validation.origin ?? -1);

    if (node) {
      goneNodes.delete(node);
      const oldRule = oldSheet.validations.find(
        ({ origin }) => origin === validation.origin,
      )?.rule;
      edits.push(...getEdits(node, validation, oldRule));
    } else {
      newNodes.push(writeValidation(root.prefix, validation));
    }
  }
  const list = findChild(root, name);
  const { children = [] } = list ?? {};
  const keptCount = children.filter((node) => !goneNodes.has(node)).length;
  const count = keptCount + newNodes.length;

  if (list && keptCount > 0) {
    if (count !== children.length) {
      edits.push(updateTag(list, [['count', count]]));
    }
    edits.push({
      end: list.contentEnd,
      start: list.contentEnd,
      text: newNodes.join(''),
    });
  } else if (count > 0) {
    // The new list takes the place of the old one
    children.forEach((node) => goneNodes.delete(node));
    edits.push(
      setChild(
        root,
        WORKSHEET_ELEMENTS,
        name,
        serialize(root.prefix + name, [['count', count]], newNodes.join('')),
      ),
    );
  }
  goneNodes.forEach((node) => removedNodes.add(node));

  return edits;
}

/** A list can get other values, cells, or refuse what it did not. */
function getEdits(
  node: XmlNode,
  { ranges, rule }: Validation,
  oldRule: undefined | ValidationRule,
): XmlEdit[] {
  const sqref = toSqref(ranges);
  const sqrefNode = findChild(node, 'sqref');
  const attributes: [string, number | string | undefined][] = [];
  const edits = getFormulaNodes(node).flatMap((child, index) => {
    const formula = rule.formulas[index];

    return formula === readFormula(getText(child))
      ? []
      : [setText(child, writeFormula(formula))];
  });

  if (sqref !== toSqref(getNodeRanges(node))) {
    if (sqrefNode) {
      edits.push(setText(sqrefNode, sqref));
    } else {
      attributes.push(['sqref', sqref]);
    }
  }
  if (rule.isStrict !== oldRule?.isStrict) {
    attributes.push(
      ['errorStyle', undefined],
      ['showErrorMessage', rule.isStrict ? 1 : undefined],
    );
  }
  return attributes.length > 0
    ? [updateTag(node, attributes), ...edits]
    : edits;
}

function writeValidation(prefix: string, { ranges, rule }: Validation): string {
  const { error, formulas, hasArrow, isStrict, operator, type } = rule;
  const hasOperator = type !== 'custom' && type !== 'list' && type !== 'none';

  return serialize(
    `${prefix}dataValidation`,
    [
      ['type', type === 'none' ? undefined : type],
      ['operator', hasOperator ? operator : undefined],
      ['allowBlank', 1],
      ['showDropDown', hasArrow ? undefined : 1],
      ['showInputMessage', 1],
      ['showErrorMessage', isStrict ? 1 : undefined],
      ['error', error],
      ['sqref', toSqref(ranges)],
    ],
    formulas
      .map((formula, index) =>
        serialize(
          `${prefix}formula${index + 1}`,
          [],
          encodeText(writeFormula(formula)),
        ),
      )
      .join(''),
  );
}
