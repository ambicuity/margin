import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The preview renders in a Web Worker, which has no DOM. These two packages ship
    // a DOM-based "browser" build; their pure-JS entries give identical output anywhere.
    alias: Object.fromEntries(
      [
        ['hast-util-from-html-isomorphic', 'index.js'],
        ['decode-named-character-reference', 'index.js'],
      ].map(([pkg, entry]) => [pkg, fileURLToPath(new URL(`./node_modules/${pkg}/${entry}`, import.meta.url))]),
    ),
  },
  // TAURI_ENV_PLATFORM tells the page which platform it was built for (src/platform).
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  // The preview renders in a module worker (src/features/preview/render.worker.ts).
  worker: { format: 'es' },
  build: {
    target: 'safari15',
    minify: 'esbuild',
    sourcemap: false,
  },
});
