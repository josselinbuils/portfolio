import { pickFile } from '@/apps/shared/utils/pickFile';

import { checkFile } from '../engine/core/checkFile';
import { type PageId } from '../types/Page';
import { ask, attempt, checkPermission, showMessage } from './messages';
import { type PDFApp } from './PDFApp';
import { clearSelection } from './selectionActions';
import { finishTyping } from './typingActions';

export async function deletePages(
  app: PDFApp,
  pageIds: PageId[],
): Promise<void> {
  await changePages(app, async () => app.engine.removePages(pageIds));
}

export async function duplicatePages(
  app: PDFApp,
  pageIds: PageId[],
): Promise<void> {
  await changePages(app, async () => app.engine.duplicatePages(pageIds));
}

export async function insertBlankPage(
  app: PDFApp,
  index: number,
): Promise<void> {
  await changePages(app, async () => {
    const pageId = await app.engine.insertBlankPage(index);
    app.setState({ scrollRequest: { pageId } });
  });
}

/** Adds the pages of another PDF at an index. */
export async function insertFile(
  app: PDFApp,
  index: number,
  file: File,
): Promise<void> {
  await changePages(app, async () => {
    const count = app.getState().pages.length;
    let password: string | undefined;
    const insert = async () => {
      showMessage(app, `Checking ${file.name}\u2026`);
      await checkFile(file, password);
      return app.engine.insertFile(file, index, password);
    };

    while ((await insert()) === 'locked') {
      password = await ask(
        app,
        password === undefined
          ? `${file.name} is protected by a password.`
          : 'This password does not open the file.',
        ['Cancel', 'Insert'],
        true,
      );

      if (password === undefined) {
        app.setState({ message: undefined });
        return;
      }
    }
    const { pages } = app.getState();
    const added = pages.length - count;

    app.setState({ scrollRequest: { pageId: pages[index].id } });
    showMessage(
      app,
      `${added} ${added > 1 ? 'pages' : 'page'} of ${file.name} inserted.`,
    );
  });
}

export async function insertPickedFile(
  app: PDFApp,
  index: number,
): Promise<void> {
  const file = await pickFile('.pdf,application/pdf');

  if (file) {
    await insertFile(app, index, file);
  }
}

/** `index` is a place between the pages, from 0 to their number. */
export async function movePages(
  app: PDFApp,
  pageIds: PageId[],
  index: number,
): Promise<void> {
  await changePages(app, async () => app.engine.movePages(pageIds, index));
}

export async function rotatePages(
  app: PDFApp,
  pageIds: PageId[],
  turns: number,
): Promise<void> {
  await changePages(app, async () => app.engine.rotatePages(pageIds, turns));
}

async function changePages(
  app: PDFApp,
  change: () => Promise<unknown>,
): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canAssemble');
    await finishTyping(app);
    clearSelection(app);
    await change();
  });
}
