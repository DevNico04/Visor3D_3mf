import { defineConfig } from 'vite';

export default defineConfig({
  // El repo vive en /<repo>/ en GitHub Pages, no en /
  base: '/Visor3D_3mf/',
  build: {
    // three.js supera 500 kB minificado; el aviso no aporta nada aquí.
    chunkSizeWarningLimit: 1500,
  },
});
