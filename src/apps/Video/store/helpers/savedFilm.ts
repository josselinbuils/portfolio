import { settleRequest } from '@/apps/shared/utils/settleRequest';

import { type Film } from '../../types/Film';
import { type MediaId } from '../../types/Media';

/** What the browser remembers of a file. */
export type SavedFile = {
  /** Where the browser cannot open the file again by itself. */
  content?: File;
  handle?: FileSystemFileHandle;
  id: MediaId;
  name: string;
  size: number;
};

export type SavedFilm = { files: SavedFile[]; film: Film };

const FILES = 'files';
const FILM = 'film';
const NAME = 'video-film';
/** In bytes. The larger files have to be chosen again. */
const CONTENT_MAX = 300_000_000;

/** Nothing if there is none, or if the browser refuses. */
export async function readSavedFilm(): Promise<SavedFilm | undefined> {
  try {
    const transaction = await open('readonly');
    const [files, film] = await Promise.all([
      settleRequest(
        transaction.objectStore(FILES).getAll() as IDBRequest<SavedFile[]>,
      ),
      settleRequest(
        transaction.objectStore(FILM).get(FILM) as IDBRequest<Film | undefined>,
      ),
    ]);
    return film && { files, film };
  } catch {
    // As if there was none
  }
}

export async function saveFile(
  id: MediaId,
  file: File,
  handle: FileSystemFileHandle | undefined,
): Promise<void> {
  const { name, size } = file;

  await write((transaction) => {
    transaction.objectStore(FILES).put({
      content: handle || size > CONTENT_MAX ? undefined : file,
      handle,
      id,
      name,
      size,
    } satisfies SavedFile);
  });
}

/** In the place of the previous one. Forgets the files that are not in `fileIds`. */
export async function saveFilm(film: Film, fileIds: MediaId[]): Promise<void> {
  await write((transaction) => {
    const files = transaction.objectStore(FILES);
    const request = files.getAllKeys();

    transaction.objectStore(FILM).put(film, FILM);
    request.addEventListener('success', () =>
      request.result
        .filter((id) => !fileIds.includes(id as MediaId))
        .forEach((id) => files.delete(id)),
    );
  });
}

async function open(mode: IDBTransactionMode): Promise<IDBTransaction> {
  const request = indexedDB.open(NAME, 1);

  request.addEventListener('upgradeneeded', () => {
    request.result.createObjectStore(FILES, { keyPath: 'id' });
    request.result.createObjectStore(FILM);
  });
  return (await settleRequest(request)).transaction([FILES, FILM], mode);
}

/** The film can be edited without being kept. */
async function write(
  change: (transaction: IDBTransaction) => void,
): Promise<void> {
  try {
    change(await open('readwrite'));
  } catch {
    // The browser refuses
  }
}
