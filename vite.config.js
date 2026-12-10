import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const local = (path) => fileURLToPath(new URL(path, import.meta.url));

// Keep Mazer's source and Sass aliases. Only the customized assessment entry
// ships; the other upstream demo sources remain available in this fork.
export default defineConfig({
  root: local('./src'),
  publicDir: 'static',
  base: './',
  // The retained upstream demo templates are references, not application entries.
  optimizeDeps: { entries: ['index.html'] },
  resolve: {
    alias: {
      '@': local('./src'),
      '~bootstrap': local('./node_modules/bootstrap'),
      '~bootstrap-icons': local('./node_modules/bootstrap-icons'),
      '~perfect-scrollbar': local('./node_modules/perfect-scrollbar'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Mazer/Bootstrap still use Sass's legacy imports and color helpers.
        silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'],
      },
    },
  },
  build: { outDir: local('./dist'), emptyOutDir: true, target: 'es2022' },
});
