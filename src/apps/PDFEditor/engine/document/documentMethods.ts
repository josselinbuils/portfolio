import {
  type Annotation,
  type AnnotationChanges,
  type AnnotationId,
  type NewAnnotation,
} from '../../types/Annotation';
import {
  type OpenResult,
  type Permissions,
  type SaveResult,
  type StepId,
} from '../../types/Document';
import { type FieldId, type FormField } from '../../types/FormField';
import { type OutlineItem, type PageLink } from '../../types/Outline';
import { type PageId } from '../../types/Page';
import { checkPermission } from '../core/checkPermission';
import { type Engine } from '../core/Engine';
import { addAnnotation } from './annotations/addAnnotation';
import { changeAnnotation } from './annotations/changeAnnotation';
import { deleteAnnotations } from './annotations/deleteAnnotations';
import { readAnnotations } from './annotations/readAnnotations';
import { exportPage } from './exportPage';
import { readFields } from './forms/readFields';
import { setFieldValue } from './forms/setFieldValue';
import { readLinks } from './links/readLinks';
import { readOutline } from './links/readOutline';
import { duplicatePages } from './pages/duplicatePages';
import { insertBlankPage } from './pages/insertBlankPage';
import { insertFile } from './pages/insertFile';
import { movePages } from './pages/movePages';
import { removePages } from './pages/removePages';
import { rotatePages } from './pages/rotatePages';
import { getPrintFile, saveFile } from './saving/saveFile';

/** What changes the pages and what is laid on them, and saves the document. What cannot be done well throws a sentence and changes nothing. */
export type DocumentMethods = {
  addAnnotation: (
    pageId: PageId,
    annotation: NewAnnotation,
  ) => Promise<AnnotationId>;

  changeAnnotation: (
    pageId: PageId,
    annotationId: AnnotationId,
    changes: AnnotationChanges,
    stepId?: StepId,
  ) => void;

  deleteAnnotations: (pageId: PageId, annotationIds: AnnotationId[]) => void;

  /** The copies come after the last of these pages. */
  duplicatePages: (pageIds: PageId[]) => void;

  /** PNG of the page. `scale` is in pixels per point. */
  exportPage: (pageId: PageId, scale: number) => Blob;

  /** A new file with these pages only, in the order of the document. */
  extractPages: (pageIds: PageId[]) => Promise<SaveResult>;

  /** The ones of the page, or of the whole document, without the links and the form fields. */
  getAnnotations: (pageId?: PageId) => Annotation[];

  /** In the order of the tab key. */
  getFields: (pageId: PageId) => FormField[];

  getLinks: (pageId: PageId) => PageLink[];

  getOutline: () => OutlineItem[];

  /** The document as it is on screen, without what it does by itself, which its reader would run. */
  getPrintFile: () => Promise<Blob>;

  /** Of the size of the page before it. `index` is the one that the new page gets. */
  insertBlankPage: (index: number) => PageId;

  /** Adds the pages of another PDF, the first one getting this index. `open` once done. */
  insertFile: (
    file: Blob | Uint8Array,
    index: number,
    password?: string,
  ) => Promise<OpenResult['type']>;

  /** `index` is a place between the pages of the document as it is before, from 0 to their number. */
  movePages: (pageIds: PageId[], index: number) => void;

  /** Throws when no page would be left. */
  removePages: (pageIds: PageId[]) => void;

  /** By this number of clockwise quarter turns, that can be negative. */
  rotatePages: (pageIds: PageId[], turns: number) => void;

  /** Does not change the document, that `markSaved` tells once the file is written. */
  saveFile: () => Promise<SaveResult>;

  /**
   * The text, the values chosen in a list, or for the boxes to check the option
   * to check, empty for none.
   */
  setFieldValue: (
    fieldId: FieldId,
    value: string | string[],
    stepId?: StepId,
  ) => Promise<void>;
};

export function createDocumentMethods(engine: Engine): DocumentMethods {
  /** Nothing is changed when the author of the file does not allow it. */
  const withPermission =
    <Args extends unknown[], Result>(
      permission: keyof Permissions,
      command: (engine: Engine, ...args: Args) => Result,
    ) =>
    (...args: Args): Result => {
      checkPermission(engine, permission);
      return command(engine, ...args);
    };

  return {
    addAnnotation: withPermission('canAnnotate', addAnnotation),
    changeAnnotation: withPermission('canAnnotate', changeAnnotation),
    deleteAnnotations: withPermission('canAnnotate', deleteAnnotations),
    duplicatePages: withPermission('canAssemble', duplicatePages),
    exportPage: withPermission('canCopy', exportPage),
    extractPages: withPermission('canCopy', saveFile),
    getAnnotations: (pageId) =>
      (pageId === undefined ? engine.document.pageIds : [pageId]).flatMap(
        (id) => readAnnotations(engine, id),
      ),
    getFields: (pageId) => readFields(engine, pageId),
    getLinks: (pageId) => readLinks(engine, pageId),
    getOutline: () => readOutline(engine),
    getPrintFile: withPermission('canPrint', getPrintFile),
    insertBlankPage: withPermission('canAssemble', insertBlankPage),
    insertFile: withPermission('canAssemble', insertFile),
    movePages: withPermission('canAssemble', movePages),
    removePages: withPermission('canAssemble', removePages),
    rotatePages: withPermission('canAssemble', rotatePages),
    saveFile: () => saveFile(engine),
    setFieldValue: withPermission('canFillForms', setFieldValue),
  };
}
