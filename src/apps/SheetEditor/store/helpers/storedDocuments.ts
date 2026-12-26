import { createGUID } from '@/platform/utils/createGUID';

import { type OpenedFile } from '../../types/OpenedFile';
import { type SheetDocument } from '../useSheetStore';
import { createDocument } from './createDocument';

const CACHE = 'sheet-editor-documents';
/** With the ones of the other tabs. */
const KEPT_COUNT = 5;
/** Name in the storage of the tab of the address of its document. */
const TAB_KEY = 'sheet-editor-document';

type StoredDetails = Pick<SheetDocument, 'link' | 'name' | 'separator'> & {
  isSaved: boolean;
};

type StoredEntry = {
  /** When it was stored, which tells whether another tab did it since. */
  date: number;
  details: StoredDetails;
  response: Response;
  url: string;
};

/** Where the documents of this tab are stored. */
const entries = new WeakMap<OpenedFile, Pick<StoredEntry, 'date' | 'url'>>();

let lastChange: Promise<unknown> = Promise.resolve();

/** The ones that were not saved, then the last one of this tab, or of any other one. */
export async function loadStoredDocuments(): Promise<
  { document: SheetDocument; isSaved: boolean }[]
> {
  try {
    const stored = await readEntries(await caches.open(CACHE));
    const tabUrl = sessionStorage.getItem(TAB_KEY);
    const current = stored.find(({ url }) => url === tabUrl) ?? stored.at(-1);
    const documents = await Promise.all(
      stored
        .filter((entry) => entry !== current && !entry.details.isSaved)
        .concat(current ?? [])
        .map(loadEntry),
    );

    return documents.filter((item) => item !== undefined);
  } catch {
    // The storage is not available
    return [];
  }
}

/** Never replaces what another tab has stored. Rejects when there is no space. */
export async function storeDocument(
  file: OpenedFile,
  content: Promise<Uint8Array<ArrayBuffer>>,
  details: StoredDetails,
): Promise<void> {
  // The last document asked for stays the one of the tab
  const change = Promise.all([content, lastChange]).then(async ([data]) => {
    const cache = await caches.open(CACHE);
    const stored = await readEntries(cache);
    const entry = entries.get(file);
    const date = Date.now();
    const url = stored.some(
      (item) => item.url === entry?.url && item.date === entry.date,
    )
      ? (entry?.url ?? '')
      : new URL(`/sheet-editor/${createGUID()}.xlsx`, location.href).href;

    await cache.put(
      url,
      new Response(data, {
        // A header only has ASCII characters
        headers: {
          details: encodeURIComponent(JSON.stringify({ date, details })),
        },
      }),
    );
    entries.set(file, { date, url });
    sessionStorage.setItem(TAB_KEY, url);

    // The oldest ones, once there is no more any saved one
    await Promise.all(
      stored
        .filter((item) => item.url !== url)
        .reverse()
        .sort(
          (first, second) =>
            Number(first.details.isSaved) - Number(second.details.isSaved),
        )
        .slice(KEPT_COUNT - 1)
        .map((item) => cache.delete(item.url)),
    );
  });
  lastChange = change.catch(() => undefined);
  await change;
}

async function loadEntry({ date, details, response, url }: StoredEntry) {
  const { isSaved, link, name, separator } = details;

  try {
    const document = await createDocument(
      new Uint8Array(await response.arrayBuffer()),
      name,
      { link, separator },
    );
    entries.set(document.file, { date, url });

    return { document, isSaved };
  } catch {
    // Its content is not a document
  }
}

/** From the oldest one. */
async function readEntries(cache: Cache): Promise<StoredEntry[]> {
  const stored = await Promise.all(
    (await cache.keys()).map(async (request) => {
      const response = await cache.match(request);

      return (
        response && {
          ...(JSON.parse(
            decodeURIComponent(response.headers.get('details') ?? ''),
          ) as Pick<StoredEntry, 'date' | 'details'>),
          response,
          url: request.url,
        }
      );
    }),
  );

  return stored
    .filter((entry) => entry !== undefined)
    .sort((first, second) => first.date - second.date);
}
