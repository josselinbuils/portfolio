export type DatasetDescriptor = {
  is3D: boolean;
  name: string;
  previewURL: string | undefined;
  /** To download, in bytes. */
  size: number;
  url: string;
};
