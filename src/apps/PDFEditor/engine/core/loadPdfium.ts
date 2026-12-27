import { type DocumentFunctions } from '../document/documentFunctions';
import { type EditFunctions } from '../edit/editFunctions';
import { type CoreFunctions } from './coreFunctions';
import { createMemory, type Memory, type MemoryExports } from './createMemory';
import { type FileSource } from './FileSource';
import { type Pointer } from './handles';

/** The functions of the wasm, and what is needed to call them. */
export type Pdfium = CoreFunctions &
  DocumentFunctions &
  EditFunctions &
  Memory & {
    /** The index of the function that reads a file for the wasm, which gives it the key of `sources`. */
    fileReader: number;
    /** Memory was refused to the wasm, which explains a crash. */
    isMemoryFull: () => boolean;
    /** There may not be enough left to draw a page and to save the document. */
    isMemoryLow: () => boolean;
    /** Files that the wasm reads. */
    sources: Map<number, FileSource>;
  };

type Exports = MemoryExports & {
  __indirect_function_table: WebAssembly.Table;
  __wasm_call_ctors: () => void;
  _emscripten_stack_restore: (pointer: Pointer) => void;
  emscripten_stack_get_current: () => Pointer;
  emscripten_stack_init: () => void;
  setThrew: (threw: number, value: number) => void;
};

type HostFunction = (...args: number[]) => unknown;

/** Error code of the system for a file that does not exist. */
const ENOENT = 44;
const BLOCK_SIZE = 2 ** 24;
const MEMORY_LIMIT = 3 * 2 ** 29;
/** A page full of empty fields can take 700 MB while it is drawn. */
const MEMORY_RESERVE = MEMORY_LIMIT / 2;
const WASM_PAGE_SIZE = 2 ** 16;

/**
 * Runs PDFium without the code that comes with it. The wasm has no access to
 * the network nor to the disk: it only reads the files of `sources`.
 */
export async function loadPdfium(module: WebAssembly.Module): Promise<Pdfium> {
  const sources = new Map<number, FileSource>();
  let isFull = false;

  // The exports exist before the wasm calls one of these functions
  const hostFunctions: Record<string, HostFunction> = {
    _abort_js: () => {
      throw new WebAssembly.RuntimeError('The wasm stopped.');
    },
    _emscripten_get_now_is_monotonic: () => 1,
    _emscripten_memcpy_js: (target, source, size) =>
      new Uint8Array(wasm.memory.buffer).copyWithin(
        target,
        source,
        source + size,
      ),
    // Comes back to where `invoke_` was called
    _emscripten_throw_longjmp: () => {
      // oxlint-disable-next-line typescript/only-throw-error
      throw Infinity;
    },
    _gmtime_js: writeDate,
    // The files are dated in UTC, which does not tell where the visitor is
    _localtime_js: writeDate,
    _tzset_js: () => {},
    emscripten_date_now: () => Date.now(),
    emscripten_get_now: () => performance.now(),
    emscripten_resize_heap: (size) => {
      const { memory: heap } = wasm;
      // As a signed number above 2 GB
      const wantedSize = size >>> 0;

      if (wantedSize > MEMORY_LIMIT) {
        isFull = true;
        return 0;
      }
      const newSize = Math.min(
        MEMORY_LIMIT,
        Math.max(wantedSize, heap.buffer.byteLength * 1.2),
      );
      try {
        heap.grow(
          Math.ceil((newSize - heap.buffer.byteLength) / WASM_PAGE_SIZE),
        );
        return 1;
      } catch {
        isFull = true;
        return 0;
      }
    },
    environ_get: () => 0,
    environ_sizes_get: (count, size) => {
      const view = memory.getView();
      view.setUint32(count, 0, true);
      view.setUint32(size, 0, true);
      return 0;
    },
    EPDF_FillFromHostCrypto: (pointer, size) => {
      crypto.getRandomValues(new Uint8Array(wasm.memory.buffer, pointer, size));
      return 1;
    },
    // Its messages are not shown, but it writes them again until it has a count
    fd_write: (_, parts, partsCount, writtenSize) => {
      const view = memory.getView();
      let size = 0;

      for (let index = 0; index < partsCount; index++) {
        size += view.getUint32(parts + index * 8 + 4, true);
      }
      view.setUint32(writtenSize, size, true);
      return 0;
    },
  };

  const invoke = (index: number, ...args: number[]): unknown => {
    const stack = wasm.emscripten_stack_get_current();

    try {
      return (wasm.__indirect_function_table.get(index) as HostFunction)(
        ...args,
      );
    } catch (error) {
      if (error !== Infinity) {
        throw error;
      }
      wasm._emscripten_stack_restore(stack);
      wasm.setThrew(1, 0);
    }
  };

  function writeDate(...args: (bigint | number)[]): void {
    const date = new Date(Number(args[0]) * 1000);
    const pointer = Number(args.at(-1));
    const view = memory.getView();

    [
      date.getUTCSeconds(),
      date.getUTCMinutes(),
      date.getUTCHours(),
      date.getUTCDate(),
      date.getUTCMonth(),
      date.getUTCFullYear() - 1900,
      date.getUTCDay(),
    ].forEach((value, index) =>
      view.setInt32(pointer + index * 4, value, true),
    );
  }

  const imports: WebAssembly.Imports = {};

  for (const { module: moduleName, name } of WebAssembly.Module.imports(
    module,
  )) {
    imports[moduleName] ??= {};
    imports[moduleName][name] =
      hostFunctions[name] ??
      (name.startsWith('invoke_') ? invoke : () => -ENOENT);
  }

  const { exports } = await WebAssembly.instantiate(module, imports);
  const wasm = exports as Exports;
  const functions = exports as CoreFunctions &
    DocumentFunctions &
    EditFunctions;
  const memory = createMemory(wasm);

  wasm.__wasm_call_ctors();
  wasm.emscripten_stack_init();
  memory.withMemory((allocator) => {
    // Version 2 of the structure, everything else being the default
    functions.FPDF_InitLibraryWithConfig(allocator.ints([2, 0, 0, 0]));
  });

  const fileReader = wasm.__indirect_function_table.grow(1);
  wasm.__indirect_function_table.set(
    fileReader,
    createFileReader((key, position, buffer, size) => {
      const part = sources.get(key)?.read(position >>> 0, size);

      if (!part) {
        return 0;
      }
      new Uint8Array(wasm.memory.buffer).set(part, buffer);
      return 1;
    }),
  );

  return {
    ...functions,
    ...memory,
    fileReader,
    isMemoryFull: () => isFull,
    isMemoryLow: () => {
      if (wasm.memory.buffer.byteLength <= MEMORY_LIMIT - MEMORY_RESERVE) {
        return false;
      }
      // What the wasm already has can be free, in several places
      const blocks = Array.from({ length: MEMORY_RESERVE / BLOCK_SIZE }, () =>
        wasm.malloc(BLOCK_SIZE),
      );
      blocks.forEach((block) => wasm.free(block));
      return blocks.includes(0);
    },
    sources,
  };
}

/**
 * The table of functions of the wasm only takes functions of another wasm:
 * this one has a single function, of 4 numbers that gives a number, and only
 * calls the callback.
 */
function createFileReader(
  callback: (
    key: number,
    position: number,
    buffer: Pointer,
    size: number,
  ) => number,
): unknown {
  const module = new WebAssembly.Module(
    // prettier-ignore
    new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0,
      // Type: (i32, i32, i32, i32) => i32
      1, 9, 1, 96, 4, 127, 127, 127, 127, 1, 127,
      // Import: e.f
      2, 7, 1, 1, 101, 1, 102, 0, 0,
      // Export: f
      7, 5, 1, 1, 102, 0, 0,
    ]),
  );
  return new WebAssembly.Instance(module, { e: { f: callback } }).exports.f;
}
