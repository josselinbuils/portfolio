import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/** Undefined when the file does not exist. */
export async function readFile(filePath: string): Promise<Buffer | undefined> {
  try {
    return await fs.readFile(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function readJSON<Content>(
  filePath: string,
): Promise<Content | undefined> {
  const content = await readFile(filePath);
  return content && (JSON.parse(content.toString()) as Content);
}

/** The file is either the previous one or the new one, even if the server stops meanwhile. */
export async function writeFile(
  filePath: string,
  content: Buffer | string,
): Promise<void> {
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;

  await fs.mkdir(path.dirname(filePath), { mode: 0o700, recursive: true });

  try {
    // Only for the user that runs the server
    await fs.writeFile(temporaryPath, content, { flush: true, mode: 0o600 });
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.rm(temporaryPath, { force: true });
    throw error;
  }
}
