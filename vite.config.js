import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative asset paths so the bundle works inside the Android WebView
  // Build number baked into the web bundle (CI run number; 0 for local builds).
  define: { __BUILD__: JSON.stringify(Number(process.env.BUILD_NUMBER || 0)) },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});
