import {
  createTextReader,
  type TextReader,
} from '../recognition/createTextReader';
import { type StepId } from '../types/Document';
import { type PageId } from '../types/Page';
import { type RecognizedText } from '../types/Text';
import { isScan } from '../utils/isScan';
import { waitForContent } from './contentActions';
import { createStepId } from './createStepId';
import { waitForState } from './helpers/waitForState';
import { attempt, checkPermission, showMessage } from './messages';
import { type PDFApp } from './PDFApp';

/** Of the longest side of a page, in pixels. Tesseract finds fewer words with more. */
const PICTURE_SIZE = 2800;

/**
 * Adds the words read in the picture of the current page, or of all the scanned
 * ones, as a single step. The document can be changed in the meantime.
 */
export async function recognizeText(
  app: PDFApp,
  scope: 'page' | 'scans',
): Promise<void> {
  const { getState, setState, subscribe } = app;
  const { currentIndex, openId, pages, recognition } = getState();
  const currentId = pages[currentIndex].id;
  const controller = new AbortController();
  const { signal } = controller;
  const stepId = createStepId();
  const stop = () => controller.abort();
  const show = (label: string, progress?: number) => {
    if (!signal.aborted) {
      setState({ recognition: { label, progress, stop } });
    }
  };
  let pageCount = 0;

  if (recognition) {
    return;
  }
  await attempt(app, async () => {
    checkPermission(app, 'canEdit');
    setState({ message: undefined });
    show(
      scope === 'page'
        ? 'Loading the text recognition'
        : 'Looking for the scanned pages',
    );
    // As when another file is opened, or the window closed
    const unsubscribe = subscribe(
      (state) => state.recognition?.stop !== stop && stop(),
    );

    try {
      let pageIds =
        scope === 'page' ? [currentId] : await findScans(app, signal);

      if (pageIds.length === 0) {
        showMessage(app, 'There is no scanned page.');
        return;
      }
      const reader = createTextReader(signal);
      await reader.load((ratio) => show('Loading the text recognition', ratio));

      while (pageIds.length > 0) {
        const texts: RecognizedText[] = [];

        try {
          for (const [index, id] of pageIds.entries()) {
            const { length } = pageIds;
            const text = await readPage(app, id, reader, signal, (ratio) =>
              show(
                `Recognizing the text${length > 1 ? `: page ${index + 1} of ${length}` : ''}`,
                (index + ratio) / length,
              ),
            );
            texts.push(...(text ? [text] : []));
          }
        } finally {
          // Those read before an error, or before it was stopped, are kept
          const counts = await addTexts(app, openId, texts, stepId);

          pageCount += counts.filter(Boolean).length;
          // Changed since they were read
          pageIds = texts
            .filter((_, index) => counts[index] === undefined)
            .map(({ pageId }) => pageId);
        }
      }
      if (pageCount === 0) {
        showMessage(app, 'No new text was found.');
      }
    } finally {
      unsubscribe();
      stop();

      if (pageCount > 0) {
        showMessage(
          app,
          `The text of ${pageCount > 1 ? `${pageCount} pages` : 'the page'} was recognized.`,
        );
        await waitForContent(app, currentId);
      }
      if (getState().recognition?.stop === stop) {
        setState({ recognition: undefined });
      }
    }
  });
}

/** Gives the number of words added to each page, if it is still the one that was read. */
async function addTexts(
  app: PDFApp,
  openId: number,
  texts: RecognizedText[],
  stepId: StepId,
): Promise<(number | undefined)[]> {
  if (texts.length === 0) {
    return [];
  }
  // A text being typed keeps the objects of its page
  await waitForState(
    app,
    (state) =>
      state.openId !== openId || (state.status === 'open' && !state.typing),
  );
  return app.getState().openId === openId
    ? Promise.all(
        texts.map(async (text) => app.engine.addRecognizedText(text, stepId)),
      )
    : texts.map(() => 0);
}

async function findScans(
  { getState, withSignal }: PDFApp,
  signal: AbortSignal,
): Promise<PageId[]> {
  const engine = withSignal(signal);
  const pageIds: PageId[] = [];

  for (const page of getState().pages) {
    const [lines, objects] = await Promise.allSettled([
      engine.getTextLines(page.id),
      engine.getObjects(page.id),
    ]);
    signal.throwIfAborted();

    // The damaged pages are left out
    if (
      lines.status === 'fulfilled' &&
      objects.status === 'fulfilled' &&
      isScan(page, { lines: lines.value, objects: objects.value })
    ) {
      pageIds.push(page.id);
    }
  }
  return pageIds;
}

/** Nothing if the page was deleted. */
async function readPage(
  { getState, withSignal }: PDFApp,
  pageId: PageId,
  reader: TextReader,
  signal: AbortSignal,
  onProgress: (ratio: number) => void,
): Promise<RecognizedText | undefined> {
  const page = getState().pages.find(({ id }) => id === pageId);

  if (!page) {
    return undefined;
  }
  onProgress(0);
  const { version } = page;
  const { pixels, scale } = await withSignal(signal).drawContent(
    pageId,
    PICTURE_SIZE,
  );
  return {
    pageId,
    version,
    words: await reader.read(pixels, scale, onProgress),
  };
}
