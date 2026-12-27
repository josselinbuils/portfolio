import { type PageId, type PageInfo } from '../types/Page';
import { attempt, showError } from './messages';
import { type PageContent, type PDFApp } from './PDFApp';

export function forgetContent({ setState }: PDFApp, pageId: PageId): void {
  setState(({ contents }) => ({
    contents: { ...contents, [pageId]: undefined },
  }));
}

/** The previous content stays until the new one is there. */
export async function readContent(
  app: PDFApp,
  { id, version }: PageInfo,
  signal: AbortSignal,
): Promise<void> {
  const engine = app.withSignal(signal);

  /** A page that is partly read is better than none. */
  async function read<Item>(items: Promise<Item[]>): Promise<Item[]> {
    return items.catch((error: unknown) => {
      signal.throwIfAborted();
      showError(app, error);
      return [];
    });
  }

  await attempt(app, async () => {
    const [annotations, fields, lines, links, objects] = await Promise.all([
      read(engine.getAnnotations(id)),
      read(engine.getFields(id)),
      read(engine.getTextLines(id)),
      read(engine.getLinks(id)),
      read(engine.getObjects(id)),
    ]);
    const content: PageContent = {
      annotations,
      fields,
      lines,
      links,
      objects,
      version,
    };

    app.setState(({ contents, move }) => ({
      contents: { ...contents, [id]: content },
      move: move?.isOver && move.pageId === id ? undefined : move,
    }));
  });
}

/** Until the page is read again after a change. */
export async function waitForContent(
  { getState, subscribe }: PDFApp,
  pageId: PageId,
): Promise<void> {
  const isRead = () => {
    const { contents, pages } = getState();
    const page = pages.find(({ id }) => id === pageId);
    return !page || contents[pageId]?.version === page.version;
  };

  if (!isRead()) {
    await new Promise<void>((resolve) => {
      const unsubscribe = subscribe(() => {
        if (isRead()) {
          unsubscribe();
          resolve();
        }
      });
    });
  }
}
