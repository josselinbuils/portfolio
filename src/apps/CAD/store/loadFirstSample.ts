import { getSampleDocument, getSamples } from '../utils/projectClient';
import { parseDocument, type SavedDocument } from '../utils/savedDocument';

/** The app waits for it before it opens. */
const TIMEOUT_MS = 5000;

/** What the new visitors see. Undefined when the server cannot give it. */
export async function loadFirstSample(): Promise<SavedDocument | undefined> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    const [sample] = await getSamples(signal);

    return parseDocument(await getSampleDocument(sample, signal));
  } catch {
    // The app also works offline
  }
}
