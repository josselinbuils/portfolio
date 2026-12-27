import { type OpenResult } from '../../types/Document';
import { FileSource } from './FileSource';
import { loadFile } from './loadFile';
import { type Pdfium } from './loadPdfium';
import { PDFDocument } from './PDFDocument';

/** What the methods of the worker act on. */
export class Engine {
  get document(): PDFDocument {
    if (!this.currentDocument) {
      throw new Error('No file is open.');
    }
    return this.currentDocument;
  }

  get hasDocument(): boolean {
    return this.currentDocument !== undefined;
  }

  private currentDocument?: PDFDocument;

  constructor(readonly pdfium: Pdfium) {}

  close(): void {
    this.currentDocument?.close();
    this.currentDocument = undefined;
  }

  /** The previous document stays open if this one does not open. */
  open(content: Blob | Uint8Array, password?: string): OpenResult {
    const source = new FileSource(content);
    const file = loadFile(this.pdfium, source, password);

    if (!file) {
      return { type: 'locked' };
    }
    this.close();
    this.currentDocument = new PDFDocument(this.pdfium, file, source, password);

    return { info: this.currentDocument.info, type: 'open' };
  }
}
