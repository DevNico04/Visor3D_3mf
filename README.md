# Visor3D_3mf

Escaparate de modelos 3MF y analizador de imprimibilidad para Bambu Lab A1 Mini. Aplicación web estática con Vite + TypeScript, desplegada en GitHub Pages.

- **Galería pública**: lista los `.3mf` de `public/models/` con su thumbnail, tamaño y fecha. Un clic abre el modelo en el visor 3D.
- **Prueba local**: arrastra un `.3mf` al visor (o usa «Abrir modelo local»). El archivo se analiza en memoria y nunca se sube a ningún servidor.
- **Análisis**: porcentaje de acierto, desglose por severidad (seguro / aviso / crítico / isla), mapa de calor por cara y lista de zonas críticas. Se ejecuta en un Web Worker.
- **Presets**: parámetros de impresión con nombres en español (réplica de Bambu Studio) y herencia JSON. Los cambios se guardan en el navegador.
- La interfaz recuerda la última tab, el último preset y el último modelo abierto desde la galería (`localStorage`, prefijo `visor3d:`).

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

## Añadir modelos al portfolio (menos de 5 minutos)

1. Copia el archivo `.3mf` en `public/models/`.
2. Haz commit y push a `main`.
3. El workflow `update-models.yml` genera el thumbnail en `public/models/thumbs/` con Playwright (Chromium headless sobre `render.html`), regenera `public/models.json` y commitea ambos. Si un modelo falla al renderizar, se escribe un placeholder «Sin vista previa» y el resto sigue.
4. El workflow `deploy.yml` publica la web con el modelo nuevo.

Para regenerar `models.json` en local: `node scripts/generate-models-json.mjs`.

Para generar thumbnails en local (requiere `npx playwright install chromium` una vez): `npm run build && npm run thumbs`. Se pueden pasar nombres de modelo o ids para renderizar solo esos.

Nota: los modelos se guardan en `public/models/` (no en `models/`) para que Vite los copie a `dist/` y queden disponibles en GitHub Pages. El proyecto se sirve en la subruta `/Visor3D_3mf/`, y todas las rutas usan `import.meta.env.BASE_URL`.

Los modelos de Bambu Studio que guardan los objetos en archivos aparte (`3D/Objects/*.model` con `p:path`) se expanden antes de parsearlos (`src/viewer/loaders.ts`), porque `ThreeMFLoader` de three.js no soporta esa extensión.

## Cambiar presets

Los presets viven en `public/presets/` (`base.json`, `a1mini.json`, `pla_basic.json`, `petg_basic.json`) y se encadenan con `inherits`:

- `base` define los valores base de impresión y los umbrales `analysis.safeAngleDeg` / `analysis.warnAngleDeg`.
- `a1mini` hereda de `base` y añade los datos de la impresora.
- `pla_basic` y `petg_basic` heredan de `a1mini`.

Para cambiar los valores por defecto de un preset, edita su JSON y haz push. Para usar otro preset: pestaña **Project** → «Preset activo». Los cambios hechos en el panel de ajustes se guardan como *overrides* en `localStorage` (`visor3d:overrides:<presetId>`) y se pueden exportar o resetear desde **Project**.

Cada campo del panel tiene un tooltip «?» con una explicación breve; el texto está en `descriptionEs` de `src/presets/schema.ts`. Para añadir un campo nuevo: añádelo en `presets/` y en `PRESET_SECTIONS` de `src/presets/schema.ts` (tipo, rango, opciones, unidad y si afecta al análisis).

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy.yml`, que construye el proyecto y lo publica en GitHub Pages.

URL esperada: <https://devnico04.github.io/Visor3D_3mf/>

> En el repo de GitHub hay que activar Pages con origen **GitHub Actions** (Settings → Pages → Source: GitHub Actions).

## Límites conocidos

- El análisis trabaja sobre geometría fusionada en el hilo principal antes de enviarla al Worker; modelos muy grandes (más de ~500k triángulos) pueden tardar más y usar bastante memoria.
- La detección de islas es geométrica y aproximada: no conoce el relleno real, los soportes ni la orientación óptima de impresión.
- El análisis se recalcula con los umbrales del preset activo; el resto de parámetros son informativos.
- Los modelos abiertos en local no se recuerdan al recargar (solo los de la galería). Los archivos con extensiones distintas de `.3mf` se rechazan.
- La app necesita WebGL y un navegador reciente (Chrome, Firefox o Safari actuales). En navegadores sin WebGL el visor no se muestra.
- GitHub Pages debe estar activado manualmente con origen **GitHub Actions**.
- No hay backend: todo el estado vive en el navegador (`localStorage`) y los datos se leen de archivos estáticos del repo.

## Estado

- [x] Fase 0 — Setup y despliegue
- [x] Fase 1 — Visor 3D con carga local
- [x] Fase 2 — Galería y `models.json`
- [x] Fase 3 — Análisis: ángulos (Worker)
- [x] Fase 4 — Islas, scoring y mapa de calor
- [x] Fase 5 — Panel tipo Bambu Studio y presets
- [x] Fase 6 — Thumbnails con Playwright
- [x] Fase 7 — Pulido UI/UX
