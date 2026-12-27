/** Only exists in the workers. */
declare const FileReaderSync: new () => {
  readAsArrayBuffer: (blob: Blob) => ArrayBuffer;
};

const CHUNK_SIZE = 2 ** 18;
const MAX_CHUNKS = 64;

/**
 * What the wasm reads a file from. A file of the visitor stays on the disk: its
 * parts are read when they are needed, which only works in a worker.
 */
export class FileSource {
  /** The file was changed, moved or deleted since it was opened. */
  isLost = false;

  get size(): number {
    return this.content instanceof Blob
      ? this.content.size
      : this.content.length;
  }

  /** The most recent ones last. */
  private readonly chunks = new Map<number, Uint8Array>();

  constructor(private content: Blob | Uint8Array) {}

  /** Needed before something is written in the file, since it cannot be read any more after that. */
  async keepInMemory(): Promise<void> {
    if (this.content instanceof Blob) {
      try {
        this.content = new Uint8Array(await this.content.arrayBuffer());
        this.chunks.clear();
      } catch (error) {
        console.error(error);
        this.isLost = true;
      }
    }
  }

  read(position: number, size: number): Uint8Array | undefined {
    if (!(this.content instanceof Blob)) {
      return this.content.subarray(position, position + size);
    }
    const part = new Uint8Array(size);
    const end = position + size;

    try {
      // PDFium mostly asks for 512 bytes at a time
      for (
        let index = Math.floor(position / CHUNK_SIZE);
        index * CHUNK_SIZE < end;
        index++
      ) {
        const chunkStart = index * CHUNK_SIZE;
        const start = Math.max(position, chunkStart);

        part.set(
          this.getChunk(this.content, index).subarray(
            start - chunkStart,
            end - chunkStart,
          ),
          start - position,
        );
      }
      return part;
    } catch (error) {
      console.error(error);
      this.isLost = true;
    }
  }

  private getChunk(blob: Blob, index: number): Uint8Array {
    const chunk =
      this.chunks.get(index) ??
      new Uint8Array(
        new FileReaderSync().readAsArrayBuffer(
          blob.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
        ),
      );

    this.chunks.delete(index);
    this.chunks.set(index, chunk);

    if (this.chunks.size > MAX_CHUNKS) {
      this.chunks.delete(this.chunks.keys().next().value as number);
    }
    return chunk;
  }
}
