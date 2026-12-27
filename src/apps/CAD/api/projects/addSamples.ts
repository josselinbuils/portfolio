import fs from 'node:fs/promises';

import { SAMPLES } from '../../samples/samples';
import { parseContent } from './parseBody';
import { createProject, PROJECTS_PATH } from './projectStore';

/** The first projects of a new server. The owner can then change them from the app. */
export async function addSamples(): Promise<void> {
  try {
    await fs.access(PROJECTS_PATH);
    return;
  } catch {
    // It was never started
  }
  for (const { getDocument, getPicture, name } of SAMPLES) {
    const [document, picture] = await Promise.all([
      getDocument(),
      getPicture(),
    ]);
    await createProject(
      name,
      true,
      parseContent({ document, picture: picture.toString('base64') }),
    );
  }
}
