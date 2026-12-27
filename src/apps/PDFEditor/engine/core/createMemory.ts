import { type Pointer } from './handles';

/** Reserves memory that is freed when `withMemory` ends. */
export type Allocator = {
  bytes: (data: Uint8Array) => Pointer;
  /** Filled with zeros. */
  empty: (size: number) => Pointer;
  floats: (values: number[]) => Pointer;
  ints: (values: number[]) => Pointer;
  /** For the arguments called FPDF_BYTESTRING. */
  utf8: (text: string) => Pointer;
  /** For the arguments called FPDF_WIDESTRING. */
  utf16: (text: string) => Pointer;
};

export type Memory = ReturnType<typeof createMemory>;

export type MemoryExports = {
  free: (pointer: Pointer) => void;
  malloc: (size: number) => Pointer;
  memory: WebAssembly.Memory;
};

export function createMemory({ free, malloc, memory }: MemoryExports) {
  let cachedView = new DataView(memory.buffer);

  /** Growing the memory detaches the previous buffer. */
  const getView = () => {
    if (cachedView.buffer !== memory.buffer) {
      cachedView = new DataView(memory.buffer);
    }
    return cachedView;
  };

  const readBytes = (pointer: Pointer, size: number) =>
    new Uint8Array(memory.buffer, pointer, size).slice();

  const readNumbers =
    (size: number, read: (view: DataView, position: number) => number) =>
    (pointer: Pointer, count: number): number[] => {
      const view = getView();
      return Array.from({ length: count }, (_, index) =>
        read(view, pointer + index * size),
      );
    };

  /**
   * Everything that is reserved with the allocator is freed at the end, even on
   * an error: nothing that points to it may be kept, and the callback cannot be
   * asynchronous.
   */
  function withMemory<Result>(
    callback: (allocator: Allocator) => Result,
  ): Result {
    const pointers: Pointer[] = [];
    const reserve = (size: number) => {
      const pointer = malloc(size);

      if (pointer === 0 && size > 0) {
        throw new Error('This file needs more memory than the app can use.');
      }
      pointers.push(pointer);
      return pointer;
    };
    const bytes = (data: Uint8Array) => {
      const pointer = reserve(data.length);
      new Uint8Array(memory.buffer).set(data, pointer);
      return pointer;
    };

    try {
      return callback({
        bytes,
        empty: (size) => {
          const pointer = reserve(size);
          new Uint8Array(memory.buffer).fill(0, pointer, pointer + size);
          return pointer;
        },
        floats: (values) =>
          bytes(new Uint8Array(Float32Array.from(values).buffer)),
        ints: (values) => bytes(new Uint8Array(Int32Array.from(values).buffer)),
        utf8: (text) => bytes(new TextEncoder().encode(`${text}\0`)),
        utf16: (text) =>
          bytes(
            new Uint8Array(
              // NaN after the end of the text gives the final zero
              Uint16Array.from({ length: text.length + 1 }, (_, index) =>
                text.charCodeAt(index),
              ).buffer,
            ),
          ),
      });
    } finally {
      pointers.forEach((pointer) => free(pointer));
    }
  }

  return {
    getView,
    /** Copy, that stays valid whatever the wasm does next. */
    readBytes,
    readDoubles: readNumbers(8, (view, position) =>
      view.getFloat64(position, true),
    ),
    readFloats: readNumbers(4, (view, position) =>
      view.getFloat32(position, true),
    ),
    readInts: readNumbers(4, (view, position) => view.getInt32(position, true)),
    /**
     * For the functions that write a text ending with a zero in a buffer and
     * give its size in bytes: `read` is called twice, first without a buffer.
     */
    readText: (
      encoding: 'utf-8' | 'utf-16le',
      read: (buffer: Pointer, size: number) => number,
    ): string =>
      withMemory((allocator) => {
        const size = read(0, 0);

        if (size <= 0) {
          return '';
        }
        const buffer = allocator.empty(size);
        read(buffer, size);

        return new TextDecoder(encoding)
          .decode(readBytes(buffer, size))
          .replace(/\0+$/, '');
      }),
    withMemory,
  };
}
