import { FEATURE_LABELS } from '../constants';
import { type Feature } from '../types/Feature';
import { migrateProfiles } from './migrateProfiles';
import { parseCredit } from './partsLibrary/partCredit';

/** The one of the files that keep the whole history. */
export const PROJECT_EXTENSION = '.cad';

const CACHE_URL = '/cad-editor-document.json';
const STORAGE_KEY = 'cad-editor-document';
const VERSION = 2;

let lastJSON: string;
let lastWrite: Promise<unknown> = Promise.resolve();

export type SavedDocument = {
  /** Sketch being edited. */
  draft?: Feature;
  features: Feature[];
  /** Bodies and sketches whose visibility is not the default one. */
  toggledIds: string[];
};

export async function loadDocument(): Promise<SavedDocument | undefined> {
  try {
    const json =
      localStorage.getItem(STORAGE_KEY) ??
      (await (await caches.match(CACHE_URL))?.text());

    return json === undefined ? undefined : parseDocument(json);
  } catch {
    // The storage is not available or its content is not a document
  }
}

/** Returns undefined when the content does not come from this version of the app or from the previous one. */
export function parseDocument(json: string): SavedDocument | undefined {
  const { draft, features, toggledIds, version } = JSON.parse(json) as Partial<
    SavedDocument & { version: number }
  >;

  if (
    (version === 1 || version === VERSION) &&
    Array.isArray(features) &&
    Array.isArray(toggledIds) &&
    features.every(({ type }) => Object.hasOwn(FEATURE_LABELS, type))
  ) {
    return {
      draft: draft?.type === 'sketch' ? draft : undefined,
      features: (version === 1 ? migrateProfiles(features) : features).map(
        checkCredit,
      ),
      toggledIds,
    };
  }
}

/**
 * The documents too large for the local storage go in a cache, which has more
 * room. Rejects when it is full too.
 */
export async function saveDocument(
  savedDocument: SavedDocument,
): Promise<void> {
  const json = serialiseDocument(savedDocument);
  lastJSON = json;

  try {
    // At once, as the page may be about to close
    localStorage.setItem(STORAGE_KEY, json);
  } catch {
    const write = lastWrite.then(() => writeInCache(json));
    lastWrite = write.catch(() => undefined);
    await write;
  }
}

export function serialiseDocument(savedDocument: SavedDocument): string {
  return JSON.stringify({ ...savedDocument, version: VERSION });
}

/** The part is kept without its credit when it is not one. */
function checkCredit(feature: Feature): Feature {
  return feature.type === 'import' && feature.part !== undefined
    ? { ...feature, part: parseCredit(feature.part) }
    : feature;
}

async function writeInCache(json: string): Promise<void> {
  // The document can change faster than it is written
  if (json !== lastJSON) {
    return;
  }
  const cache = await caches.open(STORAGE_KEY);
  await cache.put(CACHE_URL, new Response(json));

  if (json === lastJSON) {
    localStorage.removeItem(STORAGE_KEY);
  }
}
