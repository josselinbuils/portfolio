import { type Feature } from '../types/Feature';

/** Shared by all the steps of a same document, so that undoing does not lose its project. */
export type DocumentLink = {
  /** Undefined when the document is not saved online. */
  projectId?: string;
  /** The step that was opened or downloaded, unknown when it was changed before the page was loaded. */
  savedFeatures?: Feature[];
};

const links = new WeakMap<Feature[], DocumentLink>();

/** Gives the project of a document to its next step. */
export function followDocument(
  features: Feature[],
  previousFeatures: Feature[],
): void {
  if (!links.has(features)) {
    links.set(features, getDocumentLink(previousFeatures));
  }
}

export function getDocumentLink(features: Feature[]): DocumentLink {
  return links.get(features) ?? startDocument(features);
}

/** Separates a document from the previous one. */
export function startDocument(
  features: Feature[],
  projectId?: string,
): DocumentLink {
  const link = { projectId, savedFeatures: features };
  links.set(features, link);
  return link;
}
