import { type StoredFile } from '../../../utils/fileSaver';
import { getFreeName } from '../../../utils/getFreeName';

export function areSameFiles(
  files: StoredFile[],
  otherFiles: StoredFile[],
): boolean {
  return (
    files.length === otherFiles.length &&
    files.every((file) => hasFile(otherFiles, file))
  );
}

export function hasFile(files: StoredFile[], file: StoredFile): boolean {
  return files.some((other) => isSameFile(other, file));
}

/**
 * Puts together what changed on two sides since `base`. Nothing that was typed
 * is lost: a file that both have changed is kept twice, the local one under
 * another name.
 */
export function mergeFiles(
  base: StoredFile[],
  local: StoredFile[],
  remote: StoredFile[],
): StoredFile[] {
  const names = new Set([...local, ...remote].map(({ name }) => name));
  const copies: StoredFile[] = [];

  const files = [...names].map((name) => {
    const [baseFile, localFile, remoteFile] = [base, local, remote].map(
      (list) => list.find((file) => file.name === name),
    );

    if (isSameFile(localFile, baseFile) || isSameFile(localFile, remoteFile)) {
      return remoteFile;
    }
    if (isSameFile(remoteFile, baseFile) || !remoteFile?.content) {
      return localFile;
    }
    if (localFile?.content) {
      copies.push(localFile);
    }
    return remoteFile;
  });

  for (const copy of copies) {
    const name = getFreeName(copy.name, [...names]);

    names.add(name);
    files.push({ ...copy, name });
  }
  return files.filter((file) => file !== undefined);
}

function isSameFile(
  file: StoredFile | undefined,
  other: StoredFile | undefined,
): boolean {
  return file?.name === other?.name && file?.content === other?.content;
}
