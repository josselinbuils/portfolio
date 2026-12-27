import { type Validation, type ValidationType } from '../../types/Validation';
import { readFormula } from './fileFormulas';
import { getNodeRanges, readOperator } from './ruleNodes';
import { findAll, findChild, getText, isTrue, type XmlNode } from './xml';

const TYPES: readonly ValidationType[] = [
  'custom',
  'date',
  'decimal',
  'list',
  'textLength',
  'time',
  'whole',
];

/** Elements that have the formulas, where the extensions have them in a child. */
export function getFormulaNodes(node: XmlNode): XmlNode[] {
  return ['formula1', 'formula2'].flatMap((name) => {
    const child = findChild(node, name);

    return child ? [findChild(child, 'f') ?? child] : [];
  });
}

/** All the validations of a sheet, in the order of the file. */
export function getValidationNodes(root: XmlNode): XmlNode[] {
  return findAll(root, 'dataValidation');
}

export function readValidations(root: XmlNode): Validation[] {
  return getValidationNodes(root).flatMap((node, origin) => {
    const { attributes } = node;
    const error = attributes.get('error');
    const ranges = getNodeRanges(node);

    return ranges.length > 0
      ? {
          origin,
          ranges,
          rule: {
            ...(error && { error }),
            formulas: getFormulaNodes(node).map((formula) =>
              readFormula(getText(formula)),
            ),
            // The name of the attribute says the opposite of what it does
            hasArrow: !isTrue(attributes.get('showDropDown')),
            isStrict:
              isTrue(attributes.get('showErrorMessage')) &&
              (attributes.get('errorStyle') ?? 'stop') === 'stop',
            operator: readOperator(node) ?? 'between',
            type:
              TYPES.find((type) => type === attributes.get('type')) ?? 'none',
          },
        }
      : [];
  });
}
