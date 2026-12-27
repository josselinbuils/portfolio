import { printFile } from '@/apps/shared/utils/printFile';
import { download } from '@/platform/utils/download';

import { type SaveResult } from '../types/Document';
import { type PageId } from '../types/Page';
import { getRedactions } from '../utils/getRedactions';
import { hasChanges } from '../utils/hasChanges';
import { pickPDF, pickPDFToSave } from '../utils/pickFile';
import { ask, attempt, checkPermission, showMessage } from './messages';
import { applyRedactions } from './objectActions';
import {
  NEW_DOCUMENT,
  type OpenedFile,
  type PDFApp,
  type PDFState,
} from './PDFApp';
import sampleUrl from './sample.pdf?url';
import { finishTyping } from './typingActions';

/** 200 dpi. */
const PICTURE_SCALE = 200 / 72;

/** Goes back to the previous file, where it was, when the new one is not opened. */
export function cancelOpening({ setState }: PDFApp): void {
  setState(({ currentIndex, pages }) => ({
    lockedFile: undefined,
    ...(pages.length > 0
      ? {
          scrollRequest: { pageId: pages[currentIndex].id },
          status: 'open',
        }
      : { status: 'empty' }),
  }));
}

/** Whether the open file can be left, once its changes are saved or given up. */
export async function confirmLeaving(app: PDFApp): Promise<boolean> {
  await finishTyping(app);
  const state = app.getState();

  if (!hasChanges(state)) {
    return true;
  }
  const answer = await ask(
    app,
    `Save the changes made in ${state.file.name}?`,
    ['Cancel', "Don't save", 'Save'],
  );
  return answer === 'Save' ? save(app) : answer === "Don't save";
}

export async function exportPage(app: PDFApp): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canCopy');
    await finishTyping(app);
    const { currentIndex, file, pages } = app.getState();
    const { id } = pages[currentIndex];

    if (await settleRedactions(app, 'export', [id])) {
      download(
        `${getBaseName(file)} - page ${currentIndex + 1}.png`,
        await app.engine.exportPage(id, PICTURE_SCALE),
      );
    }
  });
}

export async function extractPages(
  app: PDFApp,
  pageIds: PageId[],
): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canCopy');
    await finishTyping(app);
    const { file, pages } = app.getState();
    const numbers = getPageNumbers(pages, pageIds);

    if (await settleRedactions(app, 'extract', pageIds)) {
      const result = await app.engine.extractPages(pageIds);

      if (await confirmFile(app, result, 'Extract anyway')) {
        download(`${getBaseName(file)} - ${numbers}.pdf`, result.file);
      }
    }
  });
}

export function getPageNumbers(
  pages: PDFState['pages'],
  pageIds: PageId[],
): string {
  const numbers = pages.flatMap(({ id }, index) =>
    pageIds.includes(id) ? [index + 1] : [],
  );
  return `${numbers.length > 1 ? 'pages' : 'page'} ${numbers.join(', ')}`;
}

/** Opens the dialog that makes a lighter copy of what is on screen, saved or not. */
export async function openCompression(app: PDFApp): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canEdit');
    await finishTyping(app);

    if (await settleRedactions(app, 'compress')) {
      const source = await app.engine.getFileToCompress();

      if (await confirmFile(app, source, 'Compress anyway')) {
        app.setState({ compression: source });
      }
    }
  });
}

export async function openFile(
  app: PDFApp,
  content: File,
  handle?: FileSystemFileHandle,
): Promise<void> {
  if (await confirmLeaving(app)) {
    await load(app, { content, handle, name: content.name });
  }
}

export async function openPickedFile(app: PDFApp): Promise<void> {
  await attempt(app, async () => {
    const file = await pickPDF();

    if (file) {
      await openFile(app, file.content, file.handle);
    }
  });
}

export async function openSample(app: PDFApp): Promise<void> {
  await attempt(app, async () => {
    if (!(await confirmLeaving(app))) {
      return;
    }
    // Refused without network
    const response = await fetch(sampleUrl).catch(() => undefined);

    if (!response?.ok) {
      cancelOpening(app);
      throw new Error('The sample could not be loaded.');
    }
    await load(app, {
      content: new File([await response.blob()], 'Sample.pdf'),
      name: 'Sample.pdf',
    });
  });
}

/** Opens the file that asks for a password. */
export async function openWithPassword(
  app: PDFApp,
  password: string,
): Promise<void> {
  const { lockedFile } = app.getState();

  if (lockedFile) {
    await load(app, lockedFile, password);
  }
}

/** Prints what is on screen, saved or not. */
export async function print(app: PDFApp): Promise<void> {
  await attempt(app, async () => {
    checkPermission(app, 'canPrint');
    await finishTyping(app);

    if (!(await settleRedactions(app, 'print'))) {
      return;
    }
    const file = await app.engine.getPrintFile();

    if (navigator.pdfViewerEnabled) {
      await printFile(file);
    } else {
      download(app.getState().file.name, file);
      showMessage(
        app,
        'This browser cannot print a PDF: the file was downloaded instead.',
      );
    }
  });
}

/** Returns whether it is saved. */
export async function save(app: PDFApp): Promise<boolean> {
  return saveIn(app, () => Promise.resolve(app.getState().file));
}

export async function saveAs(app: PDFApp): Promise<boolean> {
  return saveIn(app, async () => {
    const { name } = app.getState().file;
    const handle = await pickPDFToSave(name);

    return { handle, name: handle?.name ?? name };
  });
}

export function saveCompressedFile(app: PDFApp, content: Blob): void {
  const name = `${getBaseName(app.getState().file)} - compressed.pdf`;

  download(name, content);
  app.setState({ compression: undefined });
  showMessage(app, `${name} is saved.`);
}

/** With the password of the author, everything is allowed. */
export async function unlockPermissions(
  app: PDFApp,
  password: string,
): Promise<void> {
  await attempt(app, async () =>
    app.setState({
      info: await app.engine.unlockPermissions(password),
      message: undefined,
    }),
  );
}

/** Tells how the file differs from what is on screen. */
async function confirmFile(
  app: PDFApp,
  { differentPages, leftTexts }: SaveResult,
  answer: string,
): Promise<boolean> {
  const sentences: string[] = [];

  if (differentPages.length > 0) {
    const numbers = getPageNumbers(app.getState().pages, differentPages);

    sentences.push(
      `The file does not look the same as on screen on ${numbers}.`,
    );
  }
  if (leftTexts.length > 0) {
    const texts = leftTexts.map((text) => `\u201c${text}\u201d`).join(', ');

    sentences.push(
      `Words that were redacted are still in the file, out of sight: ${texts}.`,
    );
  }
  return (
    sentences.length === 0 ||
    (await ask(app, sentences.join('\n'), ['Cancel', answer])) === answer
  );
}

function getBaseName({ name }: OpenedFile): string {
  return name.replace(/\.pdf$/i, '');
}

/** Such as `page 3` or `pages 1, 4`. */

async function load(
  app: PDFApp,
  { content, handle, name }: OpenedFile & { content: File },
  password?: string,
): Promise<void> {
  const { engine, getState, setState } = app;

  setState({ message: undefined, status: 'loading' });
  const result = await attempt(app, async () =>
    engine.openFile(content, password),
  );

  if (result?.type === 'open') {
    setState({
      ...NEW_DOCUMENT,
      file: { handle, name },
      info: result.info,
      openId: getState().openId + 1,
      status: 'open',
    });
  } else if (result) {
    setState({
      lockedFile: { content, handle, isWrong: password !== undefined, name },
      status: 'locked',
    });
  } else {
    cancelOpening(app);
  }
}

async function saveIn(
  app: PDFApp,
  getTarget: () => Promise<OpenedFile>,
): Promise<boolean> {
  const { engine, setState } = app;

  const isSaved = await attempt(app, async () => {
    const target = await getTarget();
    // Asks for the permission, which the browser only allows just after a click
    // or a key. The file is not changed before it is closed.
    const writable = await target.handle
      ?.createWritable()
      .catch(() => undefined);

    try {
      await finishTyping(app);

      if (!(await settleRedactions(app, 'save'))) {
        return false;
      }
      const result = await engine.saveFile();

      if (!(await confirmFile(app, result, 'Save anyway'))) {
        return false;
      }
      if (writable) {
        await engine.keepFileInMemory();
        await writable.write(result.file);
        await writable.close();
      } else {
        download(target.name, result.file);
      }
    } finally {
      // Does nothing once it is closed
      await writable?.abort().catch(() => undefined);
    }
    await engine.markSaved();
    setState({ file: target });
    showMessage(app, `${target.name} is saved.`);
    return true;
  });

  return isSaved ?? false;
}

/** What is only marked would still be in what leaves the app. */
async function settleRedactions(
  app: PDFApp,
  action: 'compress' | 'export' | 'extract' | 'print' | 'save',
  pageIds?: PageId[],
): Promise<boolean> {
  const findRedactions = () =>
    getRedactions(app.getState()).filter(
      ({ pageId }) => pageIds?.includes(pageId) ?? true,
    );
  const redactions = findRedactions();

  if (redactions.length === 0) {
    return true;
  }
  const leave = `${action[0].toUpperCase()}${action.slice(1)} as it is`;
  const redact = `Redact and ${action}`;
  const answer = await ask(
    app,
    [
      'The areas to redact are only marked: their content is still in the file.',
      ...(await app.engine.checkRedactions(redactions)),
    ].join('\n'),
    ['Cancel', leave, redact],
  );

  if (answer === redact) {
    await applyRedactions(app, redactions);
    return findRedactions().length === 0;
  }
  return answer === leave;
}
