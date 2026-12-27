import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

import { createMethods, type EngineMethods } from '../core/createMethods';
import { Engine } from '../core/Engine';
import { loadPdfium } from '../core/loadPdfium';

const { fetch } = globalThis;

/** The files that come with the app are next to its code, which Node cannot fetch. */
globalThis.fetch = async (input, init) =>
  input instanceof URL && input.protocol === 'file:'
    ? new Response(await readFile(input))
    : fetch(input, init);

/** The real engine, without a worker. */
export async function createTestEngine(): Promise<{
  engine: Engine;
  methods: EngineMethods;
}> {
  const wasmPath = createRequire(import.meta.url).resolve(
    '@embedpdf/engine-runtime-wasm32/embedpdf.wasm',
  );
  const module = await WebAssembly.compile(await readFile(wasmPath));
  const engine = new Engine(await loadPdfium(module));

  return { engine, methods: createMethods(engine) };
}

/** One of `files`, or any file from its absolute path. */
export async function readTestFile(name: string): Promise<Uint8Array> {
  return new Uint8Array(
    await readFile(path.resolve(import.meta.dirname, 'files', name)),
  );
}
