import { type SheetLimits } from '../../types/OpenedFile';
import { type Parts, readRelations, type Relation } from './relations';
import { findAll, type XmlNode } from './xml';

/** Parts of a sheet that are copied and moved with it. */
const KNOWN_RELATIONS = new Set([
  'comments',
  'customProperty',
  'drawing',
  'hyperlink',
  'image',
  'printerSettings',
  'table',
  'threadedComment',
  'vmlDrawing',
]);

const RELATION_NAMES: Record<string, string> = {
  control: 'form controls',
  ctrlProp: 'form controls',
  oleObject: 'an embedded document',
  package: 'an embedded document',
  pivotTable: 'a pivot table',
  queryTable: 'a table linked to a data source',
  slicer: 'slicers',
  timeline: 'a timeline',
};

/** Elements that hold addresses in a way that the app does not know. */
const UNKNOWN_ELEMENTS = [
  'dataConsolidate',
  'singleXmlCells',
  'smartTags',
  'webPublishItems',
];

const KNOWN_EXTENSIONS = new Set([
  'conditionalFormattings',
  'dataValidations',
  'ignoredErrors',
  'PLV',
  'protectedRanges',
  'slicerList',
  'sparklineGroups',
  'timelineRefs',
  'webExtensions',
]);

const FILTER_TYPES = ['pivotTable', 'slicer', 'timeline'];

export async function getLimits({
  hasDataTable,
  parts,
  relations,
  root,
}: {
  hasDataTable: boolean;
  parts: Parts;
  relations: readonly Relation[];
  root: XmlNode;
}): Promise<SheetLimits> {
  const tableRelations = await Promise.all(
    relations
      .filter(({ type }) => type === 'table')
      .map(({ target }) => readRelations(parts, target)),
  );
  const unknownRelation = [...relations, ...tableRelations.flat()].find(
    ({ type }) => !KNOWN_RELATIONS.has(type),
  )?.type;
  const extensions = root.children
    .filter(({ name }) => name === 'extLst')
    .flatMap(({ children }) => children.flatMap((ext) => ext.children));
  const hasUnknownElement =
    UNKNOWN_ELEMENTS.some((name) => findAll(root, name).length > 0) ||
    extensions.some(({ name }) => !KNOWN_EXTENSIONS.has(name));
  const content = unknownRelation
    ? (RELATION_NAMES[unknownRelation] ?? 'something this app does not know')
    : hasDataTable
      ? 'a data table'
      : hasUnknownElement
        ? 'something this app does not know'
        : undefined;
  const hasFilters =
    parts.keys().some((path) => /(?:slicer|timeline)Cache/i.test(path)) &&
    relations.some(({ type }) => FILTER_TYPES.includes(type));

  return {
    ...(unknownRelation && {
      duplicate: `This sheet cannot be duplicated, because it has ${content}.`,
    }),
    ...(hasFilters && {
      remove: 'This sheet cannot be deleted, because it is used by slicers.',
    }),
    ...(content && {
      structure: `Rows and columns cannot be added or removed in this sheet, because it has ${content}.`,
    }),
  };
}
