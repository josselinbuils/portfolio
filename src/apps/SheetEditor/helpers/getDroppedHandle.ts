type ItemWithHandle = DataTransferItem & {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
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
