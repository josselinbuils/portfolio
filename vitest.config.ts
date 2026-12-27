import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts so that tests do not load the page plugin
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\/root\//, replacement: `${import.meta.dirname}/` },
      {
        find: /^@\//,
        replacement: `${path.resolve(import.meta.dirname, 'src')}/`,
      },
    ],
  },
  test: {
    include: ['{config,server,src,tools}/**/*.test.ts?(x)'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
