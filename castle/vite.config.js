import { defineConfig } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const configUrl = new URL('./', import.meta.url);
const configDir = fileURLToPath(configUrl);
const relativeOutDir = fileURLToPath(new URL('./dist/castle/', configUrl));

export default defineConfig({
  root: configDir,
  base: '/castle/',
  build: {
    outDir: relativeOutDir,
    emptyOutDir: true,
    rollupOptions: {
      input: fileURLToPath(new URL('./index.html', configUrl)),
    },
  },
  server: { host: '0.0.0.0', port: 5177 },
});
