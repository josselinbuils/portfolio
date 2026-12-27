import { type DocumentInfo, type DocumentState } from '../../types/Document';
import { type PageId, type PageInfo } from '../../types/Page';
import { type FileSource } from './FileSource';
import { type DocumentHandle } from './handles';
import { Journal } from './Journal';
import { LoadedPage } from './LoadedPage';
import { type LoadedFile } from './loadFile';
import { type Pdfium } from './loadPdfium';
import { type PageGeometry, readPageGeometry } from './readPageGeometry';
import { readPageTurns } from './readPageTurns';
import { readPermissions } from './readPermissions';

/** A page keeps its pictures in memory once they are decoded. */
const MAX_RECENT_PAGES = 6;

/**
 * The open document. Its pages are never moved nor removed in PDFium, only in
 * `pageIds`, and the new ones are added after the others: the identifier of a
 * page is therefore its index in PDFium.
 */
export class PDFDocument {
  readonly journal = new Journal(
    (pages) => this.handleChange(pages),
    () => this.pdfium.isMemoryLow(),
  );

  /** The pages of the document, in its order. Only the changes of the journal set it. */
  pageIds: PageId[];

  get handle(): DocumentHandle {
    return this.file.handle;
  }

  get info(): DocumentInfo {
    const { handle, pdfium } = this;

    return {
      hasForm: pdfium.FPDF_GetFormType(handle) !== 0,
      isProtected: pdfium.EPDF_IsEncrypted(handle) !== 0,
      isSigned: pdfium.FPDF_GetSignatureCount(handle) > 0,
      permissions: readPermissions(pdfium, handle),
      title: pdfium.withMemory((allocator) => {
        const tag = allocator.utf8('Title');
        return pdfium.readText('utf-16le', (buffer, size) =>
          pdfium.FPDF_GetMetaText(handle, tag, buffer, size),
        );
      }),
    };
  }

  /** The same object as long as nothing changes. */
  get state(): DocumentState {
    const { journal } = this;

    this.cachedState ??= {
      canRedo: journal.canRedo,
      canUndo: journal.canUndo,
      isChanged: journal.isChanged,
      pages: this.pageIds.map((id) => this.getPageInfo(id)),
      stepCount: journal.stepCount,
    };
    return this.cachedState;
  }

  private cachedState?: DocumentState;

  /** Pages with changed objects, which closing them would lose. */
  private readonly editedPages = new Map<PageId, LoadedPage>();

  /** Files that the pages added to the document still read. */
  private readonly files: Pick<LoadedFile, 'close'>[] = [];

  private readonly geometries = new Map<PageId, PageGeometry>();

  private readonly pageInfos = new Map<PageId, PageInfo>();

  /** The most recent ones last. */
  private readonly recentPages = new Map<PageId, LoadedPage>();

  private readonly versions = new Map<PageId, number>();

  constructor(
    private readonly pdfium: Pdfium,
    private readonly file: LoadedFile,
    readonly source: FileSource,
    /** The one that opened the file. */
    readonly password?: string,
  ) {
    this.pageIds = Array.from(
      { length: pdfium.FPDF_GetPageCount(file.handle) },
      (_, index) => index,
    );
  }

  close(): void {
    [...this.editedPages.values(), ...this.recentPages.values()].forEach(
      (page) => page.close(),
    );
    this.file.close();
    this.files.forEach((file) => file.close());
  }

  /**
   * To change the objects of a page: it stays loaded from now on, so that they
   * can be kept by the journal. Their changes have to be written in the
   * document with `FPDFPage_GenerateContent` before it is saved.
   */
  editPage(id: PageId): LoadedPage {
    const page = this.getPage(id);

    this.recentPages.delete(id);
    this.editedPages.set(id, page);
    return page;
  }

  /** The ones to write in the document before it is saved. */
  getEditedPages(): LoadedPage[] {
    return [...this.editedPages.values()];
  }

  /** Not to be kept: it can be closed after the current command. */
  getPage(id: PageId): LoadedPage {
    const page =
      this.editedPages.get(id) ??
      this.recentPages.get(id) ??
      new LoadedPage(this.pdfium, this.handle, id);

    if (!this.editedPages.has(id)) {
      this.recentPages.delete(id);
      this.recentPages.set(id, page);
    }
    if (this.recentPages.size > MAX_RECENT_PAGES) {
      this.closeRecentPage(this.recentPages.keys().next().value as PageId);
    }
    return page;
  }

  /** Without the content of the page, which can be long to read. */
  getPageGeometry(id: PageId): PageGeometry {
    const { geometries, handle, pdfium } = this;
    const cachedGeometry = geometries.get(id);

    if (cachedGeometry) {
      return cachedGeometry;
    }
    const page = pdfium.EPDFDoc_StartLoadPageByObjectNumber(
      handle,
      pdfium.EPDFDoc_GetPageObjectNumberByIndex(handle, id),
      0,
    );

    if (!page) {
      throw new Error('This page is damaged and cannot be read.');
    }
    try {
      const geometry = readPageGeometry(pdfium, handle, page, id);
      geometries.set(id, geometry);
      return geometry;
    } finally {
      pdfium.FPDF_ClosePage(page);
    }
  }

  /** Closes the file at the same time as the document. */
  keepOpen(file: Pick<LoadedFile, 'close'>): void {
    this.files.push(file);
  }

  /** To go through many pages: the page is closed at the end, unless it was already loaded. */
  visitPage<Result>(
    id: PageId,
    callback: (page: LoadedPage) => Result,
  ): Result {
    const loadedPage = this.editedPages.get(id) ?? this.recentPages.get(id);

    if (loadedPage) {
      return callback(loadedPage);
    }
    const page = new LoadedPage(this.pdfium, this.handle, id);

    try {
      return callback(page);
    } finally {
      page.close();
    }
  }

  private closeRecentPage(id: PageId): void {
    this.recentPages.get(id)?.close();
    this.recentPages.delete(id);
  }

  private getPageInfo(id: PageId): PageInfo {
    const { handle, pdfium } = this;
    const info =
      this.pageInfos.get(id) ??
      pdfium.withMemory((allocator) => {
        const size = allocator.empty(8);
        const unit = allocator.empty(4);

        pdfium.FPDF_GetPageSizeByIndexF(handle, id, size);
        pdfium.EPDF_GetPageUserUnitByIndex(handle, id, unit);
        const [width, height] = pdfium.readFloats(size, 2);
        const [scale] = pdfium.readFloats(unit, 1);

        return {
          height: Math.max(1, height * scale),
          id,
          turns: readPageTurns(pdfium, handle, id),
          version: this.versions.get(id) ?? 0,
          width: Math.max(1, width * scale),
        };
      });

    this.pageInfos.set(id, info);
    return info;
  }

  private handleChange(pages: PageId[]): void {
    this.cachedState = undefined;

    for (const id of pages) {
      this.geometries.delete(id);
      this.pageInfos.delete(id);
      this.versions.set(id, (this.versions.get(id) ?? 0) + 1);
      // The other pages are read again from the document
      this.closeRecentPage(id);
      this.editedPages.get(id)?.refresh();
    }
  }
}
