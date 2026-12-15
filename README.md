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
```

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy.yml`, que construye el proyecto y lo publica en GitHub Pages.

URL esperada: <https://devnico04.github.io/Visor3D_3mf/>

> En el repo de GitHub hay que activar Pages con origen **GitHub Actions** (Settings → Pages → Source: GitHub Actions).

## Estado

- [x] Fase 0 — Setup y despliegue
- [x] Fase 1 — Visor 3D con carga local
- [ ] Fase 2 — Galería y `models.json`
- [ ] Fase 3 — Análisis: ángulos (Worker)
- [ ] Fase 4 — Islas, scoring y mapa de calor
- [ ] Fase 5 — Panel tipo Bambu Studio y presets
- [ ] Fase 6 — Thumbnails con Playwright
- [ ] Fase 7 — Pulido UI/UX
