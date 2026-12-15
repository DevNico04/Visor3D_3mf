# Visor3D_3mf

Escaparate de modelos 3MF y analizador de imprimibilidad para Bambu Lab A1 Mini. Aplicación web estática con Vite + TypeScript, desplegada en GitHub Pages.

El plan completo del proyecto está en [`features.md`](./features.md).

## Desarrollo

Requisitos: Node 20+.

```bash
npm install
npm run dev      # servidor local en http://localhost:5173/Visor3D_3mf/
npm run build    # typecheck + build de producción en dist/
npm run preview  # sirve dist/
npm test         # tests unitarios (Vitest)
```

## Añadir modelos al portfolio

1. Copia el archivo `.3mf` en `public/models/`.
2. Haz commit y push a `main`.
3. El workflow `update-models.yml` genera los thumbnails en `public/models/thumbs/` con Playwright (Chromium headless sobre `render.html`), regenera `public/models.json` y commitea ambos. Si un modelo falla al renderizar, se escribe un placeholder `Sin vista previa` y el resto sigue.
4. El workflow `deploy.yml` publica la web con el modelo nuevo.

Para regenerar `models.json` en local: `node scripts/generate-models-json.mjs`.

Para generar thumbnails en local (requiere `npx playwright install chromium` una vez): `npm run build && npm run thumbs`. Se pueden pasar nombres de modelo o ids para renderizar solo esos.

Nota: los modelos se guardan en `public/models/` (no en `models/`) para que Vite los copie a `dist/` y queden disponibles en GitHub Pages. El proyecto se sirve en la subruta `/Visor3D_3mf/`, y todas las rutas usan `import.meta.env.BASE_URL`.

Los modelos de Bambu Studio que guardan los objetos en archivos aparte (`3D/Objects/*.model` con `p:path`) se expanden antes de parsearlos (`src/viewer/loaders.ts`), porque `ThreeMFLoader` de three.js no soporta esa extensión.

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy.yml`, que construye el proyecto y lo publica en GitHub Pages.

URL esperada: <https://devnico04.github.io/Visor3D_3mf/>

> En el repo de GitHub hay que activar Pages con origen **GitHub Actions** (Settings → Pages → Source: GitHub Actions).

## Estado

- [x] Fase 0 — Setup y despliegue
- [x] Fase 1 — Visor 3D con carga local
- [x] Fase 2 — Galería y `models.json`
- [x] Fase 3 — Análisis: ángulos (Worker)
- [x] Fase 4 — Islas, scoring y mapa de calor
- [x] Fase 5 — Panel tipo Bambu Studio y presets
- [x] Fase 6 — Thumbnails con Playwright
- [ ] Fase 7 — Pulido UI/UX
