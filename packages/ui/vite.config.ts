import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        panel: path.resolve(__dirname, 'panel.html'),
        editor: path.resolve(__dirname, 'editor.html'),
        index: path.resolve(__dirname, 'index.html')
      },
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/node_modules/sigma/') || id.includes('/node_modules/graphology')) {
            return 'vendor-sigma';
          }
          if (
            id.includes('/node_modules/@xyflow/') ||
            id.includes('/node_modules/d3-') ||
            id.includes('/node_modules/zustand/')
          ) {
            return 'vendor-xyflow';
          }
          if (id.includes('/node_modules/elkjs/')) {
            return 'vendor-elk';
          }
          return undefined;
        }
      }
    }
  }
});
