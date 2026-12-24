import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { modelFiles } from './modelFiles';

describe('modelFiles', () => {
  it('describes the installed version of the runtime', async () => {
    const { bytes, sha256 } = modelFiles.wasm.runtime;
    const file = await readFile(
      fileURLToPath(
        import.meta
          .resolve('onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm'),
      ),
    );

    expect(file.length).toBe(bytes);
    expect(createHash('sha256').update(file).digest('hex')).toBe(sha256);
  });
});
