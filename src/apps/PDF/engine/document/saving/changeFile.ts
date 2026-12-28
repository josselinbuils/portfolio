import { type MovePlace } from '../links/movedPlaces';
import { findHolder, getPage } from './getPage';
import { keepItems } from './keepItems';
import { moveDestinations } from './moveDestinations';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';
import { pruneForm } from './pruneForm';
import { pruneLayers } from './pruneLayers';
import { pruneOutline } from './pruneOutline';
import { pruneStructure } from './pruneStructure';
import { pruneThreads } from './pruneThreads';
import { pruneTree } from './pruneTree';
import { shareCopies } from './shareCopies';

/** Everything is named by the number of its object. */
export type FileChanges = {
  /** The ones that were not in the file when it was opened. */
  addedPages: number[];
  areFieldsDrawn: boolean;
  arePagesChanged: boolean;
  /** Each copy with the page it comes from. */
  copiedPages: [copy: number, original: number][];
  /** They lead to removed pages. */
  deadLinks: number[];
  /** The form that the file can hold in another format no longer has the right values. */
  isFormChanged: boolean;
  /** Only some pages are kept, without the files attached to the document. */
  isPart: boolean;
  /** For the pages where something went down. */
  moves: Map<number, MovePlace>;
  /** The kept ones, in their new order. */
  pages: number[];
  removedAnnotations: Set<number>;
  removedBookmarks: Set<number>;
  removedPages: Set<number>;
};

const FIELD_KEYS = ['FT', 'Kids', 'T'];
const INHERITED_KEYS = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];
/** What the names of a document lead to that still makes sense for some of its pages. */
const PART_NAMES = ['Dests', 'JavaScript'];
/** What is about the whole document. */
const WHOLE_KEYS = ['AF', 'Collection', 'PieceInfo'];

/** Makes the changes for which PDFium has no function, and removes all that leads to what is removed. */
export function changeFile(file: ObjectFile, changes: FileChanges): void {
  const { addedPages, copiedPages, deadLinks, pages, removedPages } = changes;
  const catalog = file.getDictionary(file.trailer.get('Root'));

  if (!catalog) {
    throw new TypeError('The file has no catalog.');
  }
  if (changes.arePagesChanged) {
    orderPages(file, catalog, pages);
  }
  const keptAnnotations = new Set(getAnnotations(file, pages));
  keptAnnotations.forEach((number) => leaveStrangers(file, number));
  const removedAnnotations = new Set([
    ...changes.removedAnnotations,
    ...getAnnotations(file, [...removedPages]).filter(
      (number) => !keptAnnotations.has(number),
    ),
  ]);
  if (removedAnnotations.size > 0) {
    removeAnnotations(file, keptAnnotations, pages, removedAnnotations);
  }
  // They can have a border, that stays
  for (const link of deadLinks) {
    ['A', 'Dest', 'PA'].forEach((key) =>
      file.getDictionary(new PDFReference(link))?.delete(key),
    );
  }
  addedPages.forEach((page) => untagPage(file, page));

  const form = file.getDictionary(catalog.get('AcroForm'));
  const names = file.getDictionary(catalog.get('Names'));
  const outline = file.getDictionary(catalog.get('Outlines'));
  const structure = file.getDictionary(catalog.get('StructTreeRoot'));

  if (copiedPages.length > 0) {
    shareCopies(file, form, copiedPages);
  }
  if (form) {
    if (removedAnnotations.size > 0) {
      pruneForm(file, form, removedAnnotations);
    }
    if (changes.isFormChanged) {
      form.delete('XFA');
      catalog.delete('NeedsRendering');
    }
    if (changes.areFieldsDrawn) {
      form.delete('NeedAppearances');
    }
  }
  if (outline && changes.removedBookmarks.size > 0) {
    pruneOutline(file, outline, changes.removedBookmarks);
  }
  if (structure && removedPages.size + removedAnnotations.size > 0) {
    pruneStructure(file, structure, removedPages, removedAnnotations);
  }
  if (changes.moves.size > 0) {
    moveDestinations(file, catalog, pages, changes.moves);
  }
  if (removedPages.size > 0) {
    removeDestinations(file, catalog, removedPages);
    pruneThreads(file, catalog, pages, removedPages);
    // Where the pages were captured from
    ['IDS', 'Pages', 'URLS'].forEach((key) => names?.delete(key));
    catalog.delete('SpiderInfo');
  }
  if (changes.isPart) {
    names?.forEach((_, key) => {
      if (!PART_NAMES.includes(key)) {
        names.delete(key);
      }
    });
    WHOLE_KEYS.forEach((key) => catalog.delete(key));
  }
  [...removedAnnotations, ...removedPages].forEach((number) =>
    file.remove(number),
  );
  if (removedPages.size > 0) {
    pruneLayers(file, catalog, pages);
  }
  removeUsageRights(file);
}

/** They are signed, and Acrobat refuses the file once it is changed. */
export function removeUsageRights(file: ObjectFile): boolean {
  const catalog = file.getDictionary(file.trailer.get('Root'));
  const permissions = file.getDictionary(catalog?.get('Perms'));
  const isRemoved = ['UR', 'UR3'].filter((key) => permissions?.delete(key));

  return isRemoved.length > 0;
}

/** The ones that are objects of their own. */
function getAnnotations(file: ObjectFile, pages: number[]): number[] {
  return pages.flatMap((page) =>
    (file.getArray(getPage(file, page).get('Annots')) ?? []).flatMap(
      (annotation) =>
        annotation instanceof PDFReference ? [annotation.number] : [],
    ),
  );
}

/** Damaged files give as parent of a field something else, such as a picture of another page. */
function leaveStrangers(file: ObjectFile, number: number): void {
  const annotation = file.getDictionary(new PDFReference(number));
  const parent = file.getDictionary(annotation?.get('Parent'));

  if (
    annotation?.get('Subtype') === '/Widget' &&
    parent &&
    (parent.has('Type') || !FIELD_KEYS.some((key) => parent.has(key)))
  ) {
    annotation.delete('Parent');
  }
}

function orderPages(
  file: ObjectFile,
  catalog: PDFDictionary,
  pages: number[],
): void {
  const root = file.add(
    new Map<string, PDFValue>([
      ['Count', String(pages.length)],
      ['Kids', pages.map((page) => new PDFReference(page))],
      ['Type', '/Pages'],
    ]),
  );

  /** By the number of the old group of pages that holds them. */
  const sharedResources = new Map<number, PDFDictionary>();

  for (const number of pages) {
    const page = getPage(file, number);

    for (const key of INHERITED_KEYS) {
      const holder = findHolder(file, page, key);
      const value = holder?.node.get(key);

      if (
        value instanceof Map &&
        holder?.number !== undefined &&
        !pages.includes(holder.number)
      ) {
        sharedResources.set(holder.number, value);
        page.set(key, new PDFReference(holder.number));
      } else if (value !== undefined) {
        page.set(key, value);
      }
    }
  }
  // Their texts stay in the same object, as those of an encrypted file have to
  sharedResources.forEach((resources, number) => {
    const node = getPage(file, number);
    node.clear();
    resources.forEach((value, key) => node.set(key, value));
  });
  for (const number of pages) {
    const page = getPage(file, number);
    page.set('Parent', root);
    // Damaged files have some, and the page would be taken for a group of pages
    page.delete('Kids');
  }
  catalog.set('Pages', root);
}

function removeAnnotations(
  file: ObjectFile,
  keptAnnotations: Set<number>,
  pages: number[],
  removedAnnotations: Set<number>,
): void {
  // The windows of the text of the removed notes
  for (const number of removedAnnotations) {
    const popup = file.getDictionary(new PDFReference(number))?.get('Popup');

    if (popup instanceof PDFReference) {
      removedAnnotations.add(popup.number);
    }
  }
  for (const number of keptAnnotations) {
    const annotation = file.getDictionary(new PDFReference(number));
    const parent = annotation?.get('Parent');

    if (
      annotation?.get('Subtype') === '/Popup' &&
      parent instanceof PDFReference &&
      removedAnnotations.has(parent.number)
    ) {
      removedAnnotations.add(number);
    }
  }
  for (const number of pages) {
    const page = getPage(file, number);
    const annotations = file.getArray(page.get('Annots'));

    keepItems(
      annotations ?? [],
      (annotation) =>
        !(
          annotation instanceof PDFReference &&
          removedAnnotations.has(annotation.number)
        ),
    );
  }
}

function removeDestinations(
  file: ObjectFile,
  catalog: PDFDictionary,
  removedPages: Set<number>,
): void {
  const isRemoved = (value?: PDFValue): boolean => {
    const destination =
      file.getArray(value) ??
      file.getArray(file.getDictionary(value)?.get('D'));
    const page = destination?.[0];

    return page instanceof PDFReference && removedPages.has(page.number);
  };
  const names = file.getDictionary(catalog.get('Dests'));

  names?.forEach((destination, name) => {
    if (isRemoved(destination)) {
      names.delete(name);
    }
  });
  pruneTree(
    file,
    file.getDictionary(file.getDictionary(catalog.get('Names'))?.get('Dests')),
    'Names',
    isRemoved,
  );
  if (isRemoved(catalog.get('OpenAction'))) {
    catalog.delete('OpenAction');
  }
}

/** The tags of its file did not come with the page, and its numbers are those of other ones here. */
function untagPage(file: ObjectFile, number: number): void {
  const page = getPage(file, number);

  page.delete('StructParents');
  file.getArray(page.get('Annots'))?.forEach((annotation) => {
    file.getDictionary(annotation)?.delete('StructParent');
  });
}
