/** What `window` has in the browsers that can save in the same file. */
export type FilePickers = {
  showOpenFilePicker?: (options: {
    multiple?: boolean;
    types: FileType[];
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: FileType[];
  }) => Promise<FileSystemFileHandle>;
};

export type FileType = {
  accept: Record<string, string[]>;
  description: string;
};
