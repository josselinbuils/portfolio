import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { getRemovals, isRemoved } from './ruleNodes';
import { writeConditionalFormats, X14 } from './writeConditionalFormats';
import { type RowsWriting } from './writeRows';
import { writeValidations } from './writeValidations';
import { findChild, serialize, type XmlEdit, type XmlNode } from './xml';

/** Extension that has what Excel added to the bars. */
const BARS_URI = '{78C0D931-6437-407d-A8EE-F0AAD7539E65}';

/** Conditional formats and validations, which share the extensions of the sheet. */
export function writeRules(root: XmlNode, writing: RowsWriting): XmlEdit[] {
  const { oldSheet, sheet } = writing;
  const removedNodes = new Set<XmlNode>();
  const { details, edits } =
    sheet.conditionalFormats === oldSheet.conditionalFormats
      ? { details: '', edits: [] }
      : writeConditionalFormats(root, writing, removedNodes);

  // In the order of the format, as they may all be added at the same place
  return [
    ...edits,
    ...(sheet.validations === oldSheet.validations
      ? []
      : writeValidations(root, writing, removedNodes)),
    ...getRemovals(root, removedNodes),
    ...(details ? [addDetails(root, removedNodes, details)] : []),
  ];
}

/** Adds the details of some bars to the extensions of the sheet. */
function addDetails(
  root: XmlNode,
  removedNodes: ReadonlySet<XmlNode>,
  content: string,
): XmlEdit {
  const { prefix } = root;
  const list = findChild(root, 'extLst');
  const extension = list?.children.find(
    (node) =>
      node.attributes.get('uri') === BARS_URI && !isRemoved(node, removedNodes),
  );
  const groups = findChild(extension, 'conditionalFormattings');

  if (groups) {
    return { end: groups.contentEnd, start: groups.contentEnd, text: content };
  }
  const newExtension = serialize(
    `${prefix}ext`,
    [
      ['uri', BARS_URI],
      ['xmlns:x14', X14],
    ],
    serialize('x14:conditionalFormattings', [], content),
  );

  if (list && !isRemoved(list, removedNodes)) {
    // Excel wants this one before the others
    return {
      end: list.contentStart,
      start: list.contentStart,
      text: newExtension,
    };
  }
  const newList = serialize(`${prefix}extLst`, [], newExtension);

  return list
    ? { end: list.end, start: list.end, text: newList }
    : setChild(root, WORKSHEET_ELEMENTS, 'extLst', newList);
}
