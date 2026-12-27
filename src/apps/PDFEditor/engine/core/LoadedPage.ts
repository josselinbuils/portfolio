import { type Box } from '../../types/Geometry';
import { type PageId } from '../../types/Page';
import { type Matrix } from './geometry';
import {
  type DocumentHandle,
  type PageHandle,
  type TextPageHandle,
} from './handles';
import { type Pdfium } from './loadPdfium';
import { type PageGeometry, readPageGeometry } from './readPageGeometry';

/** A page of the document that PDFium has read, with its objects. */
export class LoadedPage {
  /** What is shown of the page, from 0, 0. */
  get box(): Box {
    return this.geometry.box;
  }

  get handle(): PageHandle {
    return this.pageHandle;
  }

  /** From the space of the page to the shown one. */
  get matrix(): Matrix {
    return this.geometry.matrix;
  }

  /** Not to be kept: it no longer exists after the next change of the page. */
  get textPage(): TextPageHandle {
    this.cachedTextPage ??= this.pdfium.FPDFText_LoadPage(this.handle);
    return this.cachedTextPage;
  }

  private cachedGeometry?: PageGeometry;

  private cachedTextPage?: TextPageHandle;

  private pageHandle: PageHandle;

  private get geometry(): PageGeometry {
    const { document, handle, id, pdfium } = this;

    this.cachedGeometry ??= readPageGeometry(pdfium, document, handle, id);
    return this.cachedGeometry;
  }

  constructor(
    private readonly pdfium: Pdfium,
    private readonly document: DocumentHandle,
    readonly id: PageId,
  ) {
    this.pageHandle = this.load();
  }

  close(): void {
    this.refresh();
    this.pdfium.FPDF_ClosePage(this.handle);
  }

  /** Forgets what was read from the page before it was changed. */
  refresh(): void {
    if (this.cachedTextPage) {
      this.pdfium.FPDFText_ClosePage(this.cachedTextPage);
    }
    this.cachedGeometry = undefined;
    this.cachedTextPage = undefined;
  }

  /** Reads the page again from the document, with new objects. The ones that it still has are lost. */
  reload(): void {
    this.close();
    this.pageHandle = this.load();
  }

  private load(): PageHandle {
    const handle = this.pdfium.FPDF_LoadPage(this.document, this.id);

    if (!handle) {
      throw new Error('This page is damaged and cannot be read.');
    }
    return handle;
  }
}
