type ItemWithHandle = DataTransferItem & {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
};

/** To save in the file dropped, where the browser can do it. */
export async function getDroppedHandle(
  event: DragEvent,
): Promise<FileSystemFileHandle | undefined> {
  return (await getDroppedHandles(event)).at(0);
}

/** In the order of the files dropped. */
export async function getDroppedHandles({
  dataTransfer,
}: DragEvent): Promise<(FileSystemFileHandle | undefined)[]> {
  const items: ItemWithHandle[] = [...(dataTransfer?.items ?? [])];

  return Promise.all(
    items
      .filter(({ kind }) => kind === 'file')
      .map(async (item) => {
        const handle = await item.getAsFileSystemHandle?.();

        return handle?.kind === 'file'
          ? (handle as FileSystemFileHandle)
          : undefined;
      }),
  );
}
