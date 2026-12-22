import { defineConfig } from 'vite';
import { themeColors } from './themeColors';

export default defineConfig({
  base: './',
  plugins: [themeColors()],
  esbuild: {
    jsx: 'automatic',
  },
  // src/journey/data.ts imports ../data/journey/*.json from outside app/
  server: {
    fs: { allow: ['..'] },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
