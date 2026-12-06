import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(new Date().toISOString()) },
  server: { host: '0.0.0.0', port: 5174 },
  build: {
    rollupOptions: {
      input: {
        lobby: fileURLToPath(new URL('./index.html', import.meta.url)),
        game: fileURLToPath(new URL('./game.html', import.meta.url)),
        bugtide3d: fileURLToPath(new URL('./bugtide-3d/index.html', import.meta.url)),
      },
    },
  },
});
