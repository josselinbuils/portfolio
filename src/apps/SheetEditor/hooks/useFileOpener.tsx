import { useRef } from 'preact/hooks';

import { openLocalFile } from '../store/documentActions';

/** Missing from some browsers, which cannot save in the same file. */
type FilePicker = {
  showOpenFilePicker?: (options: {
    types: { accept: Record<string, string[]>; description: string }[];
  }) => Promise<FileSystemFileHandle[]>;
};

const TYPES = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [
    '.xlsx',
    '.xlsm',
  ],
  'text/csv': ['.csv', '.tsv'],
};

/** Lets the visitor choose the file to open. */
export function useFileOpener() {
  const inputRef = useRef<HTMLInputElement>(null);

  return {
    fileInput: (
      <input
        accept={Object.values(TYPES).flat().join()}
        aria-label="File"
        hidden
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.item(0);

          if (file) {
            void openLocalFile(file);
          }
          // The same file can be opened again
          currentTarget.value = '';
        }}
        ref={inputRef}
        type="file"
      />
    ),
    pickFile: () => {
      const { showOpenFilePicker } = window as FilePicker;

      if (!showOpenFilePicker) {
        inputRef.current?.click();
        return;
      }
      showOpenFilePicker({
        types: [{ accept: TYPES, description: 'Spreadsheets' }],
      }).then(
        async ([handle]) => openLocalFile(await handle.getFile(), handle),
        () => {
          // The visitor has closed the picker
        },
      );
    },
  };
}
