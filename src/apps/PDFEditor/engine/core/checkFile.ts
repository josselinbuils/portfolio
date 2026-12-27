import { type PageId } from '../../types/Page';
import { createEngineClient } from './createEngineClient';

/** Of the whole check, after which the pages left are taken for good ones. */
const MAX_CHECK_MS = 10_000;
/** Of one page. */
const MAX_DRAWING_MS = 10_000;
const PICTURE_WIDTH = 100;

/**
 * Opens and draws a file in an engine of its own. One that stops the engine, or
 * keeps it busy for good, is refused: the open document would be lost with it.
 */
export async function checkFile(file: Blob, password?: string): Promise<void> {
  let hasCrashed = false;
  let pageIds: PageId[] = [];
  const { engine, stop } = createEngineClient({
    onBlocked: () => {},
    onCrash: () => {
      hasCrashed = true;
    },
    onStateChange: ({ pages }) => {
      pageIds = pages.map(({ id }) => id);
    },
  });
  const end = performance.now() + MAX_CHECK_MS;

  /** What only fails is told once the file is added. */
  const run = async <Result>(
    action: Promise<Result>,
  ): Promise<Result | undefined> => {
    const { promise, reject } = Promise.withResolvers<never>();
    const timeout = setTimeout(
      () =>
        reject(
          new Error('This file takes too long to draw, and was not added.'),
        ),
      MAX_DRAWING_MS,
    );
    const result = await Promise.race([
      action.catch(() => undefined),
      promise,
    ]).finally(() => clearTimeout(timeout));

    if (hasCrashed) {
      throw new Error('This file stops the PDF engine, and was not added.');
    }
    return result;
  };

  try {
    await run(engine.openFile(file, password));

    for (const pageId of pageIds) {
      if (performance.now() > end) {
        break;
      }
      const picture = await run(engine.drawThumbnail(pageId, PICTURE_WIDTH));
      picture?.pixels.close();
    }
  } finally {
    stop();
  }
}
