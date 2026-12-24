import { defineConfig } from 'vite';
import { themeColors } from './themeColors';
import { touchHover } from './touchHover';

export default defineConfig({
  base: './',
  plugins: [themeColors()],
  css: { postcss: { plugins: [touchHover()] } },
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
