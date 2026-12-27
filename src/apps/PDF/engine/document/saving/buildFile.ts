import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type DocumentHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { getPendingChanges } from '../getPendingChanges';
import { changeFile, removeUsageRights } from './changeFile';
import { cleanTexts } from './cleanTexts';
import { getFileChanges } from './getFileChanges';
import { ObjectFile } from './ObjectFile';
import { withPageLabels } from './pageLabels';
import { pruneResources } from './pruneResources';
import { removeScripts } from './removeScripts';
import { resolveColorSpaces } from './resolveColorSpaces';
import { writeObjectFile } from './writeObjectFile';

/** What was deleted is not in the file any more. */
const FLAG_FULL = 1 << 1;
/** Without the password. */
export const FLAG_READABLE = 1 << 2;
const FLAG_SUBSET_NEW_FONTS = 1 << 3;
export const COMPACT_VERSION = 15;

type BuiltFile = {
  bytes: Uint8Array<ArrayBuffer>;
  /** Some of the texts out of sight that still repeat what was redacted. */
  leftTexts: string[];
};

type Options = {
  /** Without what the file does by itself. */
  isInert: boolean;
  /** The other pages are not deleted, only left out. */
  isPart: boolean;
};

/** A whole new file with these pages, protected like the open one. */
export async function buildFile(
  engine: Engine,
  pageIds: PageId[],
  { isInert, isPart }: Options,
): Promise<BuiltFile> {
  const { document, pdfium } = engine;
  const { handle } = document;

  for (const page of document.getEditedPages()) {
    if (!pdfium.FPDFPage_GenerateContent(page.handle)) {
      throw new Error('A page that was changed could not be written.');
    }
  }
  const getNumber = (id: PageId) =>
    pdfium.EPDFDoc_GetPageObjectNumberByIndex(handle, id);
  const editedPages = document
    .getEditedPages()
    .map(({ id }) => id)
    .filter((id) => pageIds.includes(id));
  const changes = getFileChanges(engine, pageIds, isPart);
  const bytes = withPageLabels(engine, pageIds, () => writeWhole(engine));
  const file = new ObjectFile(bytes);
  const isEncrypted = pdfium.EPDF_IsEncrypted(handle) !== 0;
  const isCompact = !isEncrypted && getVersion(engine) >= COMPACT_VERSION;
  const isColorChanged = resolveColorSpaces(file, editedPages.map(getNumber));

  if (
    !changes &&
    !isColorChanged &&
    !isInert &&
    !removeUsageRights(file) &&
    (!isCompact || bytes.length <= document.source.size)
  ) {
    return { bytes, leftTexts: [] };
  }
  const { redactions } = getPendingChanges(document);
  const readableFile =
    isEncrypted && (redactions.size > 0 || changes?.removedPages.size)
      ? new ObjectFile(writeWhole(engine, FLAG_READABLE))
      : file;

  if (changes) {
    // Both keep the same objects
    new Set([file, readableFile]).forEach((item) => changeFile(item, changes));

    if (changes.removedPages.size > 0) {
      await pruneResources(file, readableFile, changes.pages);
    }
  }
  if (isInert) {
    removeScripts(file, pageIds.map(getNumber));
  }
  const leftTexts =
    redactions.size > 0
      ? await cleanTexts(file, readableFile, [...redactions].flat())
      : [];

  return { bytes: await writeObjectFile(file, isCompact), leftTexts };
}

/** 14 for PDF 1.4. */
export function getVersion({ document, pdfium }: Engine): number {
  return pdfium.withMemory((allocator) => {
    const version = allocator.empty(4);
    pdfium.FPDF_GetFileVersion(document.handle, version);
    return pdfium.readInts(version, 1)[0];
  });
}

export function writeDocument(
  pdfium: Pdfium,
  handle: DocumentHandle,
  flags = FLAG_FULL,
): Uint8Array<ArrayBuffer> {
  return pdfium.withMemory((allocator) => {
    const size = allocator.empty(4);
    const buffer = pdfium.EPDF_SaveDocumentToOwnedBuffer(handle, flags, size);

    if (!buffer) {
      throw new Error('This file could not be written.');
    }
    try {
      return pdfium.readBytes(buffer, pdfium.readInts(size, 1)[0]);
    } finally {
      pdfium.EPDF_FreeBuffer(buffer);
    }
  });
}

/** PDFium writes the objects one by one, without compressing them together. */
export function writeWhole(
  { document, pdfium }: Engine,
  extraFlag = 0,
): Uint8Array<ArrayBuffer> {
  // PDFium takes the fonts of the added pages for new ones, and loses letters of them
  const flags =
    getPendingChanges(document).addedPages.size > 0
      ? FLAG_FULL
      : FLAG_FULL | FLAG_SUBSET_NEW_FONTS;

  return writeDocument(pdfium, document.handle, flags | extraFlag);
}
