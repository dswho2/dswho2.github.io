import react from '@vitejs/plugin-react';
import { imagetools } from 'vite-imagetools';
import { defineConfig } from 'vitest/config';
import { adminPolicy } from './build/adminPolicy.ts';
import { resumePage } from './build/resumePage.ts';

export default defineConfig({
  // Relative paths, so the build also works from a subfolder or a preview host.
  base: './',
  plugins: [react(), imagetools(), resumePage(), adminPolicy()],
  worker: { format: 'es' },
  define: {
    // The prerendered page and the first client render must agree on what "today" is.
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  build: {
    target: 'es2022',
    rolldownOptions: { input: ['index.html', 'admin/index.html'] },
    // three.js is about 500 kB before compression and the list of cities about 700 kB. Both load after the page is readable.
    chunkSizeWarningLimit: 900,
  },
  test: { environment: 'node' },
});
