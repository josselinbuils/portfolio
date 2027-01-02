import preact from '@preact/preset-vite';
import crypto from 'node:crypto';
import path from 'node:path';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vite';

import { vitePluginBrotli } from './config/vitePluginBrotli.ts';
import { vitePluginPage } from './config/vitePluginPage.ts';

const output = {
  // Cloudflare looks at the extension to cache a file, and leaves out these
  assetFileNames: ({ names: [name] }: { names: string[] }) =>
    `assets/[name]${name.endsWith('.wasm') ? '.' : '-'}[hash:7].${/\.(glb|wasm)$/.test(name) ? '[ext].bin' : '[ext]'}`,
  chunkFileNames: 'assets/[name]-[hash:7].js',
  entryFileNames: 'assets/[name]-[hash:7].js',
};

const cssHashMap = new Map<string, string>();

// https://vitejs.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
  build: {
    emptyOutDir: true,
    outDir: isSsrBuild ? 'dist/server' : 'dist',
    rolldownOptions: {
      onLog: (level, log, handler) => {
        if (
          level === 'warn' &&
          ['perf_hooks', 'Use of eval'].some((entry) =>
            log.message.includes(entry),
          )
        ) {
          return;
        }
        handler(level, log);
      },
      output,
    },
    sourcemap: true,
  },
  css: {
    modules: {
      generateScopedName(name, _, css) {
        if (!cssHashMap.has(css)) {
          cssHashMap.set(
            css,
            crypto.createHash('md5').update(css).digest('hex').slice(0, 6),
          );
        }
        return `${name}_${cssHashMap.get(css)}`;
      },
    },
  },
  plugins: [
    vitePluginPage(),
    vitePluginBrotli(),
    // What it adds to refresh the components does not run in an audio worklet
    preact({ exclude: [/node_modules/, /\/Race\/sound\//] }),
    process.env.ANALYSE === 'true' && visualizer({ open: true }),
  ].filter(Boolean),
  publicDir: false,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@/root': import.meta.dirname,
    },
  },
  server: { port: 3000 },
  // Otherwise it imports React instead of Preact
  ssr: { noExternal: ['zustand'] },
  // The same names, so that an asset used on both sides is not duplicated
  // Without the sources, which would show how the computer plays in the games
  worker: {
    format: 'es',
    rolldownOptions: { output: { ...output, sourcemapExcludeSources: true } },
  },
}));
