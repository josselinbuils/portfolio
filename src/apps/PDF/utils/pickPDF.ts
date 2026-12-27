import { pickFile } from '@/apps/shared/utils/pickFile';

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

const PDF_TYPE: FileType = {
  accept: { 'application/pdf': ['.pdf'] },
  description: 'PDF files',
};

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
