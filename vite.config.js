import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const fromProject = path => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: fromProject('./src'),
  publicDir: 'static',
  base: './',
  optimizeDeps: { entries: ['index.html'] },
  resolve: {
    alias: {
      '@': fromProject('./src'),
      '~bootstrap': fromProject('./node_modules/bootstrap'),
      '~bootstrap-icons': fromProject('./node_modules/bootstrap-icons'),
      '~perfect-scrollbar': fromProject('./node_modules/perfect-scrollbar'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Mazer's Sass and Bootstrap 5 load styles using Sass's legacy helpers.
        silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'],
      },
    },
  },
  build: { outDir: fromProject('./dist'), emptyOutDir: true, target: 'es2022' },
});
