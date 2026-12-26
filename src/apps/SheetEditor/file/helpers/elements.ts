import { findChild, type XmlEdit, type XmlNode } from './xml';

/** Order that the format wants. */
export const WORKBOOK_ELEMENTS = [
  'fileVersion',
  'fileSharing',
  'workbookPr',
  'AlternateContent',
  'workbookProtection',
  'bookViews',
  'sheets',
  'functionGroups',
  'externalReferences',
  'definedNames',
  'calcPr',
  'oleSize',
  'customWorkbookViews',
  'pivotCaches',
  'smartTagPr',
  'smartTagTypes',
  'webPublishing',
  'fileRecoveryPr',
  'webPublishObjects',
  'extLst',
];
export const WORKSHEET_ELEMENTS = [
  'sheetPr',
  'dimension',
  'sheetViews',
  'sheetFormatPr',
  'cols',
  'sheetData',
  'sheetCalcPr',
  'sheetProtection',
  'protectedRanges',
  'scenarios',
  'autoFilter',
  'sortState',
  'dataConsolidate',
  'customSheetViews',
  'mergeCells',
  'phoneticPr',
  'conditionalFormatting',
  'dataValidations',
  'hyperlinks',
  'printOptions',
  'pageMargins',
  'pageSetup',
  'headerFooter',
  'rowBreaks',
  'colBreaks',
  'customProperties',
  'cellWatches',
  'ignoredErrors',
  'smartTags',
  'drawing',
  'legacyDrawing',
  'legacyDrawingHF',
  'drawingHF',
  'picture',
  'oleObjects',
  'controls',
  'AlternateContent',
  'webPublishItems',
  'tableParts',
  'extLst',
];

/** Replaces, adds or removes a child of an element, in the order of the format. */
export function setChild(
  parent: XmlNode,
  order: readonly string[],
  name: string,
  text: string,
): XmlEdit {
  const child = findChild(parent, name);

  if (child) {
    return { end: child.end, start: child.start, text };
  }
  const next = parent.children.find(
    (node) => order.indexOf(node.name) > order.indexOf(name),
  );
  const start = next?.start ?? parent.contentEnd;

  return { end: start, start, text };
}
