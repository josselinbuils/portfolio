/** Missing from some browsers, which cannot save in the same file. */
type FilePickers = {
  showOpenFilePicker?: (options: {
    types: FileType[];
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: FileType[];
  }) => Promise<FileSystemFileHandle>;
};

type FileType = { accept: Record<string, string[]>; description: string };

type ItemWithHandle = DataTransferItem & {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
};

const PDF_TYPE: FileType = {
  accept: { 'application/pdf': ['.pdf'] },
  description: 'PDF files',
};

/** To save in the file dropped, where the browser can do it. */
export async function getDroppedHandle({
  dataTransfer,
}: DragEvent): Promise<FileSystemFileHandle | undefined> {
  const item: ItemWithHandle | undefined = [
    ...(dataTransfer?.items ?? []),
  ].find(({ kind }) => kind === 'file');
  const handle = await item?.getAsFileSystemHandle?.();

  return handle?.kind === 'file' ? (handle as FileSystemFileHandle) : undefined;
}

/** Nothing if the visitor chooses none. */
export async function pickFile(accept: string): Promise<File | undefined> {
  const { promise, resolve } = Promise.withResolvers<File | undefined>();
  const input = document.createElement('input');

  input.accept = accept;
  input.hidden = true;
  input.type = 'file';
  input.addEventListener('cancel', () => resolve(undefined));
  input.addEventListener('change', () => resolve(input.files?.[0]));
  document.body.append(input);
  input.click();

  try {
    return await promise;
  } finally {
    input.remove();
  }
}

export async function pickPDF(): Promise<
  undefined | { content: File; handle?: FileSystemFileHandle }
> {
  const { showOpenFilePicker } = window as FilePickers;

  if (showOpenFilePicker) {
    const [handle] = await showOpenFilePicker({ types: [PDF_TYPE] });
    return { content: await handle.getFile(), handle };
  }
  const content = await pickFile('.pdf,application/pdf');
  return content && { content };
}

/** Nothing if the browser can only download the file. */
export async function pickPDFToSave(
  suggestedName: string,
): Promise<FileSystemFileHandle | undefined> {
  return (window as FilePickers).showSaveFilePicker?.({
    suggestedName,
    types: [PDF_TYPE],
  });
}
