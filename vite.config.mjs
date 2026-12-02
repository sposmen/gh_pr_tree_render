import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { compression } from 'vite-plugin-compression2';
import { visualizer } from 'rollup-plugin-visualizer';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => ({
  root: 'assets/src',
  build: {
    outDir: path.resolve(__dirname, '.tmp/public'),
    emptyOutDir: true,
    manifest: true,
  },
  resolve: {
    alias: {
      components: path.resolve(__dirname, 'assets/src'),
    },
  },
  plugins: [
    react(),
    compression({ algorithm: 'gzip', exclude: /\.(gz|br)$/i }),
    mode === 'analyze' && visualizer({
      filename: path.resolve(__dirname, '.tmp/analysis/bundle.html'),
      template: 'treemap',
      gzipSize: true,
      brotliSize: true,
      open: false,
    }),
  ],
  server: {
    port: 9000,
    open: true,
    proxy: {
      '/api': {
        target: 'http://localhost:1337',
        changeOrigin: true,
      },
    },
  },
}));
