import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: '0.0.0.0' },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
    // Phaser is distributed as a monolithic engine; the separate, gzipped
    // framework chunk is about 400 kB, so use a realistic raw-size threshold.
    chunkSizeWarningLimit: 1800,
  },
});
