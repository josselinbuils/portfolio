import { type Model } from '../types/Model';
import {
  getSampleDocument,
  getSampleModel,
  getSamples,
} from '../utils/projectClient';
import { parseDocument, type SavedDocument } from '../utils/savedDocument';

/** The app waits for it before it opens. */
const TIMEOUT_MS = 5000;

/** Bodies of the sample, when it is what the app opens with. */
export let firstSampleModel: Promise<Model | undefined> | undefined;

/** What the new visitors see. Undefined when the server cannot give it. */
export async function loadFirstSample(): Promise<SavedDocument | undefined> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    const sample = (await getSamples(signal)).at(0);

    if (!sample) {
      return;
    }
    firstSampleModel = getSampleModel(sample);

    return parseDocument(await getSampleDocument(sample, signal));
  } catch {
    // The app also works offline
  }
}
