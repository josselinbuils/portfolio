import { FEATURE_LABELS } from '../constants';
import { type Feature } from '../types/Feature';

const STORAGE_KEY = 'cad-editor-document';
const VERSION = 1;

export type SavedDocument = {
  /** Sketch being edited. */
  draft?: Feature;
  features: Feature[];
  /** Bodies and sketches whose visibility is not the default one. */
  toggledIds: string[];
};

export function loadDocument(): SavedDocument | undefined {
  try {
    return parseDocument(localStorage.getItem(STORAGE_KEY) ?? '');
  } catch {
    // The storage is not available or its content is not a document
  }
}

/** Returns undefined when the content does not come from this version of the app. */
export function parseDocument(json: string): SavedDocument | undefined {
  const { draft, features, toggledIds, version } = JSON.parse(json) as Partial<
    SavedDocument & { version: number }
  >;

  if (
    version === VERSION &&
    Array.isArray(features) &&
    Array.isArray(toggledIds) &&
    features.every(({ type }) => Object.hasOwn(FEATURE_LABELS, type))
  ) {
    return {
      draft: draft?.type === 'sketch' ? draft : undefined,
      features,
      toggledIds,
    };
  }
}

/** Throws when the document is too large for the browser. */
export function saveDocument(savedDocument: SavedDocument): void {
  localStorage.setItem(STORAGE_KEY, serialiseDocument(savedDocument));
}

export function serialiseDocument(savedDocument: SavedDocument): string {
  return JSON.stringify({ ...savedDocument, version: VERSION });
}
