import { pickFiles } from './pickFiles';

/** Nothing if the visitor chooses none. */
export async function pickFile(accept: string): Promise<File | undefined> {
  const [file] = await pickFiles(accept, false);
  return file;
}
