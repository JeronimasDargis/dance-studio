import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the built game works from any folder on any host.
  base: './',
  // Three.js is most of the bundle, and the game needs it straight away.
  build: { chunkSizeWarningLimit: 700 },
});
