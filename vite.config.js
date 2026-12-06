import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative asset paths so the bundle works inside the Android WebView
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});
