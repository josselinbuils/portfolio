import { type DocumentInfo, type OpenResult } from '../../types/Document';
import { type Box } from '../../types/Geometry';
import { type PageId, type PagePicture } from '../../types/Page';
import {
  type SearchResult,
  type TextLine,
  type TextMatch,
} from '../../types/Text';
import { drawPage } from './drawPage';
import { type Engine } from './Engine';
import { readTextLines } from './readTextLines';
import { searchLines } from './searchLines';

/** The other requests wait during this time at most. */
const SEARCH_DURATION_MS = 30;

export function createCoreMethods(engine: Engine) {
  const { pdfium } = engine;

  return {
    closeFile(): void {
      engine.close();
    },

    /** Without the annotations nor the form fields. `size` is the one of the longest side, in pixels. */
    drawContent(id: PageId, size: number): Promise<PagePicture> {
      return toImageBitmap(
        engine.document.visitPage(id, (page) =>
          drawPage(
            pdfium,
            page,
            size / Math.max(page.box.height, page.box.width),
            page.box,
            true,
          ),
        ),
      );
    },

    /** `scale` is in pixels per point, that of the screen included. */
    drawPage(id: PageId, scale: number, area?: Box): Promise<PagePicture> {
      return toImageBitmap(
        drawPage(pdfium, engine.document.getPage(id), scale, area),
      );
    },

    /** Drawn when nothing else is to do. `width` is in pixels. */
    drawThumbnail(id: PageId, width: number): Promise<PagePicture> {
      return toImageBitmap(
        engine.document.visitPage(id, (page) =>
          drawPage(pdfium, page, width / page.box.width),
        ),
      );
    },

    getTextLines(id: PageId): TextLine[] {
      return readTextLines(pdfium, engine.document.getPage(id));
    },

    /** To call before something is written in the file that is open, which could not be read any more. */
    async keepFileInMemory(): Promise<void> {
      await engine.document.source.keepInMemory();
    },

    /** To call once the document is written in a file. */
    markSaved(): void {
      engine.document.journal.markSaved();
    },

    openFile(file: Blob | Uint8Array, password?: string): OpenResult {
      return engine.open(file, password);
    },

    redo(): void {
      engine.document.journal.redo();
    },

    /**
     * Searches a part of the document, from an index in its list of pages, to
     * be called again with `nextIndex` as long as there is one.
     */
    searchText(query: string, startIndex = 0): SearchResult {
      const { document } = engine;
      const endTime = performance.now() + SEARCH_DURATION_MS;
      const matches: TextMatch[] = [];
      let index = startIndex;

      while (index < document.pageIds.length && performance.now() < endTime) {
        const pageId = document.pageIds[index];
        const lines = document.visitPage(pageId, (page) =>
          readTextLines(pdfium, page),
        );
        matches.push(
          ...searchLines(lines, query).map((frames) => ({ frames, pageId })),
        );
        index++;
      }
      return {
        matches,
        nextIndex: index < document.pageIds.length ? index : undefined,
      };
    },

    undo(): void {
      engine.document.journal.undo();
    },

    /** Gives all the permissions if this is the password of the author. */
    unlockPermissions(password: string): DocumentInfo {
      const { document } = engine;
      const isUnlocked = pdfium.withMemory((allocator) =>
        pdfium.EPDF_UnlockOwnerPermissions(
          document.handle,
          allocator.utf8(password),
        ),
      );

      if (!isUnlocked) {
        throw new Error('This is not the password of the author.');
      }
      return document.info;
    },
  };
}

export async function toImageBitmap({
  pixels,
  ...picture
}: PagePicture<Uint8ClampedArray<ArrayBuffer>>): Promise<PagePicture> {
  return {
    ...picture,
    pixels: await createImageBitmap(
      new ImageData(pixels, picture.width, picture.height),
    ),
  };
}
