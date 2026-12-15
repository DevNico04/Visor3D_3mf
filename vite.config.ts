import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const htmlPath = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  // El repo vive en /<repo>/ en GitHub Pages, no en /
  base: '/Visor3D_3mf/',
  build: {
    // three.js supera 500 kB minificado; el aviso no aporta nada aquí.
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // Página principal + página headless para generar thumbnails en CI.
      input: {
        main: htmlPath('index.html'),
        render: htmlPath('render.html'),
      },
    },
  },
});
