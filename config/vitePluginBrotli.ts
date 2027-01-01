import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { type Plugin } from 'vite';

/** The next ones take ten times longer for 10% less. */
const QUALITY = 9;

const compress = promisify(brotliCompress);

/** Compresses the WebAssembly files, a quarter smaller than what the proxies do on the fly. */
export function vitePluginBrotli(): Plugin {
  return {
    apply: 'build',
    name: 'vite-plugin-brotli',
    async writeBundle({ dir }, bundle) {
      const filePaths = Object.keys(bundle)
        .filter((fileName) => fileName.endsWith('.wasm.bin'))
        .map((fileName) => path.join(dir!, fileName));

      await Promise.all(
        filePaths.map(async (filePath) => {
          const data = await compress(await readFile(filePath), {
            params: {
              [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS,
              [constants.BROTLI_PARAM_QUALITY]: QUALITY,
            },
          });
          await writeFile(`${filePath}.br`, data);
        }),
      );
    },
  };
}
