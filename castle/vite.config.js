import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const configUrl = new URL('./', import.meta.url);
const configDir = fileURLToPath(configUrl);
const relativeOutDir = '../dist/castle/';

export default defineConfig({
  root: configDir,
  base: '/castle/',
  build: {
    outDir: relativeOutDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        castle: fileURLToPath(new URL('./index.html', configUrl)),
        tidePrototype: fileURLToPath(new URL('./tide-prototype/index.html', configUrl)),
      },
    },
  },
  server: { host: '0.0.0.0', port: 5177 },
});
