import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Builds the standalone edition's save validators from the shared game source.
// The browser build (vite.config.js and dist/) is unaffected.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export default defineConfig({
  publicDir: false,
  logLevel: 'warn',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: 'dist-desktop',
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    reportCompressedSize: false,
    target: 'node22',
    lib: {
      entry: 'desktop/save-validators.mjs',
      formats: ['cjs'],
      fileName: () => 'save-validators.cjs',
    },
  },
});
