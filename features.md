# Visor3D_3mf — Plan maestro del proyecto

> Documento de especificación para agentes de IA.
> Cada fase se implementa en un prompt independiente. El agente **no debe
> adelantar trabajo de fases posteriores** ni modificar código de fases ya cerradas
> salvo que la fase actual lo requiera explícitamente.

---

## 1. Contexto y objetivo

Aplicación web estática (GitHub Pages) que actúa como **escaparate/portfolio de
modelos 3MF** y, a la vez, como **analizador de imprimibilidad** para una
**Bambu Lab A1 Mini** con **PLA básico** (y otros materiales configurables).

Dos modos de uso:

1. **Galería pública**: lista los `.3mf` subidos a la carpeta `models/` del repo.
   Clic en una tarjeta → carga el modelo en el visor 3D.
2. **Prueba local**: el usuario arrastra un `.3mf` desde su equipo (o lo selecciona
   con un `<input type="file">`) y se analiza en memoria. **Nunca se sube a
   ningún servidor.**

Sobre el modelo cargado, la app ejecuta un **análisis geométrico** (ángulos de
voladizo + detección de islas) y muestra:

- **Porcentaje de acierto de impresión** (0–100 %).
- **Desglose por severidad**: seguro / aviso / crítico / isla.
- **Mapa de calor** cara por cara sobre la malla (verde → rojo).
- **Lista de zonas críticas**: área y centroide de cada isla detectada.

---

## 2. Decisiones técnicas cerradas

| # | Decisión |
|---|---|
| 1 | Portfolio público + uso privado para probar modelos propios |
| 2 | Galería desde repo (`models/`) + drag & drop local (sin subida) |
| 3 | Configuración de impresión **completa** (nivel C) |
| 4 | Réplica **exhaustiva** de la UI de Bambu Studio: pestañas *Prepare*, *Preview*, *Project*. *Device* y *Calibration* fuera (o placeholders deshabilitados) |
| 5 | Presets JSON con **herencia**: `base.json` → `a1mini.json` → `pla_basic.json` (y variantes) |
| 6 | **Vite + TypeScript** |
| 7 | **Web Worker desde Fase 1** para el análisis |
| 8 | Worker devuelve `Uint8Array` de severidad por cara (Transferable) + agregados ya calculados |
| 9 | **GitHub Actions** regenera `models.json` en cada push a `models/` |
| 10 | **Thumbnails con Playwright** en el workflow desde el principio |
| 11 | **Todo público** (sin drafts ni auth) |
| 12 | Plan en **fases secuenciales con Definition of Done** |
| 13 | Nombres de parámetros **en español** (como Bambu Studio en español) + tema **oscuro morado con gradientes sutiles** |
| 14 | Deploy con **GitHub Actions** (`actions/deploy-pages`) en cada push a `main` |

---

## 3. Stack y dependencias

- **Runtime**: navegador moderno (Chrome/Edge/Firefox/Safari recientes).
- **Build**: Vite 5+.
- **Lenguaje**: TypeScript 5+ (strict mode).
- **3D**: `three` (última estable) + addons:
  - `three/addons/loaders/3MFLoader.js`
  - `three/addons/controls/OrbitControls.js`
- **Opcional (rendimiento)**: `fast-3mf-loader` si el parseo resulta cuello de
  botella; se deja como mejora futura.
- **Estilos**: CSS puro con variables CSS (custom properties) o CSS Modules.
  **No** se usa Tailwind ni librería de UI.
- **Estado**: store ligero propio (no Redux/Zustand). Un objeto `AppState`
  tipado + suscriptores.
- **Tests**: no obligatorios en Fase 1–2. A partir de Fase 3, tests unitarios
  del motor de análisis (Vitest) para la lógica de ángulos e islas.

### Convenciones de código

- Módulos ES, `import`/`export` explícitos, sin `default export` en módulos
  internos (solo en componentes raíz si aplica).
- Nombres de archivos en `kebab-case.ts`.
- Tipos e interfaces en `PascalCase`, funciones en `camelCase`.
- Comentarios en español solo donde aporten valor (fórmulas, decisiones no
  obvias). El código (nombres de variables/funciones) en inglés.
- `strict: true` en `tsconfig.json`. Nada de `any` salvo en bordes externos
  justificados.

---

## 4. Estructura del repositorio
Visor3D_3mf/
├── .github/
│ └── workflows/
│ ├── deploy.yml # build + deploy a Pages en push a main
│ └── update-models.yml # regenera models.json + thumbnails al push en models/
├── models/
│ ├── modelo1.3mf
│ ├── modelo2.3mf
│ └── thumbs/
│ ├── modelo1.png
│ └── modelo2.png
├── presets/
│ ├── base.json
│ ├── a1mini.json
│ ├── pla_basic.json
│ └── petg_basic.json
├── public/
│ └── favicon.svg
├── scripts/
│ ├── generate-models-json.mjs # escanea models/ y escribe models.json
│ └── render-thumbnails.mjs # Playwright headless para thumbnails
├── src/
│ ├── main.ts
│ ├── app.css
│ ├── state/
│ │ └── app-state.ts
│ ├── viewer/
│ │ ├── viewer.ts # escena, cámara, renderer, luces
│ │ ├── loaders.ts # 3MFLoader + carga local/remota
│ │ └── heatmap.ts # coloreado por severidad
│ ├── analysis/
│ │ ├── analysis.worker.ts # entrada del Worker
│ │ ├── angles.ts # cálculo de normales + dot + severidad
│ │ ├── islands.ts # grafo de adyacencia + BFS
│ │ ├── scoring.ts # porcentaje de acierto
│ │ └── types.ts # AnalysisInput, AnalysisResult, ...
│ ├── ui/
│ │ ├── gallery.ts
│ │ ├── settings-panel.ts # réplica Bambu Studio
│ │ ├── tabs.ts # Prepare / Preview / Project
│ │ ├── drag-drop.ts
│ │ └── toast.ts
│ ├── presets/
│ │ ├── loader.ts # carga + resuelve herencia
│ │ └── schema.ts # tipos de preset
│ └── utils/
│ └── ...
├── index.html
├── models.json # generado por CI (no editar a mano)
├── package.json
├── tsconfig.json
├── vite.config.ts
├── PLAN.md # este documento
└── README.md

text

---

## 5. Modelo de datos

### 5.1 `models.json` (generado por CI)

```json
{
  "generatedAt": "2026-12-15T10:00:00Z",
  "models": [
    {
      "id": "modelo1",
      "name": "modelo1.3mf",
      "file": "models/modelo1.3mf",
      "thumb": "models/thumbs/modelo1.png",
      "sizeBytes": 1234567,
      "sha256": "abc123...",
      "addedAt": "2026-12-15T09:50:00Z"
    }
  ]
}
Reglas:

id = nombre del archivo sin extensión, slugified.

thumb puede ser null si el thumbnail falló → la galería usa placeholder.

Orden: por addedAt descendente (más reciente primero).

5.2 Presets con herencia
presets/base.json:

json
{
  "id": "base",
  "inherits": null,
  "values": {
    "layer_height": 0.2,
    "first_layer_height": 0.2,
    "line_width": 0.42,
    "wall_loops": 2,
    "top_shell_layers": 5,
    "bottom_shell_layers": 3,
    "sparse_infill_density": 15,
    "sparse_infill_pattern": "grid",
    "enable_support": false,
    "support_type": "normal(auto)",
    "support_threshold_angle": 30,
    "nozzle_temperature": 210,
    "nozzle_temperature_first_layer": 210,
    "bed_temperature": 60,
    "bed_temperature_first_layer": 60,
    "max_volumetric_speed": 12,
    "print_speed": 200,
    "outer_wall_speed": 200,
    "inner_wall_speed": 300,
    "travel_speed": 500
  }
}
presets/a1mini.json:

json
{
  "id": "a1mini",
  "inherits": "base",
  "values": {
    "printer_model": "Bambu Lab A1 Mini",
    "bed_size_x": 180,
    "bed_size_y": 180,
    "bed_size_z": 180,
    "nozzle_diameter": 0.4
  }
}
presets/pla_basic.json:

json
{
  "id": "pla_basic",
  "inherits": "a1mini",
  "values": {
    "filament_type": "PLA",
    "nozzle_temperature": 210,
    "bed_temperature": 60
  }
}
Reglas de resolución:

resolvePreset(id, presets): sigue la cadena inherits hasta la raíz y
fusiona values en orden (los hijos sobrescriben a los padres).

El resultado es un objeto plano tipado ResolvedPreset.

La UI muestra el preset resuelto y permite editar valores; los cambios se
guardan en localStorage bajo visor3d:overrides:<presetId>.

El botón "Cargar preset" aplica el JSON resuelto (con overrides si existen).

Campos obligatorios que el análisis consume (el resto son "de relleno" para
la réplica visual):

layer_height, nozzle_diameter, sparse_infill_density, wall_loops,
enable_support, support_threshold_angle, filament_type.

Y los umbrales de análisis: analysis.safeAngle, analysis.warnAngle
(se añaden al preset base.json como sección analysis).

5.3 Mensajería con el Worker
ts
// analysis/types.ts

export type Severity = 0 | 1 | 2 | 3; // 0=safe, 1=warn, 2=critical, 3=island

export interface AnalysisInput {
  positions: Float32Array;   // copia transferible, 3 floats por vértice
  indices: Uint32Array;      // 3 índices por triángulo
  thresholds: {
    safeAngleDeg: number;    // por defecto 45
    warnAngleDeg: number;    // por defecto 50
  };
}

export interface CriticalZone {
  id: number;
  area: number;              // mm²
  centroid: [number, number, number];
  severity: Severity;
  faceCount: number;
}

export interface AnalysisResult {
  successPct: number;                  // 0..100
  breakdown: {
    safePct: number;
    warnPct: number;
    criticalPct: number;
    islandPct: number;
  };
  faceSeverity: Uint8Array;            // 1 byte por triángulo
  zones: CriticalZone[];
  totalArea: number;
  durationMs: number;
}
Transferencia: positions, indices (hacia el Worker) y faceSeverity (de
vuelta) se pasan en la lista de Transferable, evitando copias.

6. Algoritmo de análisis (especificación)
6.1 Normales y ángulo de voladizo
Para cada triángulo con vértices a, b, c:

n = normalize(cross(b - a, c - a)) (normal).

dot = n.z (componente Z de la normal, con Z-up).

Ángulo de voladizo respecto a la vertical (0° = pared vertical, 90° = techo
horizontal hacia abajo):

Si dot >= 0: cara apunta hacia arriba → overhangAngle = 0 (seguro).

Si dot < 0: overhangAngle = asin(-dot) * 180 / π.

Verificación: dot = -1 → asin(1) = 90° ✓; dot = -sin(50°) →
asin(sin(50°)) = 50° ✓; dot = 0 → 0° ✓.

6.2 Clasificación por umbral (A1 Mini + PLA por defecto)
overhangAngle <= safeAngleDeg (45°): seguro.

safeAngleDeg < overhangAngle <= warnAngleDeg (45°–50°): aviso.

overhangAngle > warnAngleDeg (50°): crítico.

Los umbrales son configurables vía thresholds en AnalysisInput. El preset
base.json incluye analysis.safeAngleDeg = 45 y analysis.warnAngleDeg = 50.

6.3 Detección de islas
Construcción del grafo de adyacencia:

Mapear edgeKey(vi, vj) = min(vi,vj) * N + max(vi,vj) → lista de triángulos
que comparten esa arista.

Dos triángulos son vecinos si comparten una arista.

Detección:

Marcar como semilla todos los triángulos cuya cara toca la base
(minZ global de la malla, con tolerancia 1e-4) o que son seguros
(overhangAngle <= safeAngleDeg).

BFS multi-source desde todas las semillas.

Los triángulos no visitados que son críticos o de aviso → isla.

Agrupar triángulos no visitados por componente conexa (BFS secundario) →
cada componente es una CriticalZone con severidad = 3 (island).

Complejidad esperada: O(F log F) por el Map de aristas. Para modelos de hasta
~500k triángulos debe ejecutarse en < 2 s en un portátil moderno.

6.4 Scoring
Sea A_seguro, A_aviso, A_critico, A_isla las áreas (mm²) de cada grupo
y A_total = sum. Ponderación:

text
peso = 1.0 * A_seguro + 0.7 * A_aviso + 0.3 * A_critico + 0.0 * A_isla
successPct = 100 * peso / A_total
El área de un triángulo se calcula como 0.5 * |cross(b-a, c-a)|.

7. UI — réplica de Bambu Studio
7.1 Layout general
Header (fijo, ~48 px): logo/nombre "Visor3D_3mf", botón "Abrir modelo
local", botón "Cargar preset", indicador de estado del análisis.

Tabs debajo del header: Prepare · Preview · Project. (Se muestran
Device y Calibration deshabilitadas con tooltip "No disponible en modo
web".)

Contenido (debajo de las tabs, ocupa el resto):

Prepare: panel izquierdo (settings) + canvas 3D a la derecha.

Preview: canvas 3D a pantalla casi completa + leyenda de colores
flotante + panel colapsable con estadísticas.

Project: tarjeta con nombre del proyecto, preset activo resuelto,
botones "Exportar preset" / "Resetear overrides".

Footer discreto: enlace al repo, versión de la app.

7.2 Panel de settings (Prepare)
Estructura de acordeones colapsables, todos cerrados por defecto salvo
Calidad:

Calidad

Altura de capa (layer_height)

Altura de primera capa (first_layer_height)

Anchura de línea (line_width)

Resistencia

Bucles de pared (wall_loops)

Capas superiores (top_shell_layers)

Capas inferiores (bottom_shell_layers)

Densidad de relleno (sparse_infill_density)

Patrón de relleno (sparse_infill_pattern)

Velocidad

Velocidad de impresión (print_speed)

Velocidad de pared exterior (outer_wall_speed)

Velocidad de pared interior (inner_wall_speed)

Velocidad de desplazamiento (travel_speed)

Velocidad volumétrica máxima (max_volumetric_speed)

Soporte

Activar soportes (enable_support, checkbox)

Tipo de soporte (support_type, select)

Ángulo umbral de soporte (support_threshold_angle)

Filamento

Tipo de filamento (filament_type, select: PLA, PLA+, PETG)

Temperatura de boquilla (nozzle_temperature)

Temperatura de cama (bed_temperature)

Análisis (sección propia, no de Bambu Studio)

Ángulo seguro (analysis.safeAngleDeg, slider 30–60, default 45)

Ángulo de aviso (analysis.warnAngleDeg, slider 40–70, default 50)

Cada campo lleva su etiqueta en español y debajo, en gris tenue, el nombre
técnico en inglés entre paréntesis (layer_height), para que coincida 1:1 con
los JSON y con Bambu Studio.

Al cambiar un campo que afecta al análisis (los de las secciones Análisis y
Soporte, más layer_height y nozzle_diameter), se dispara un re-análisis
debounced (300 ms) y se actualiza el porcentaje en el header.

7.3 Panel de resultados (Preview)
Leyenda fija arriba a la izquierda del canvas:

Verde #22c55e — Seguro

Amarillo #eab308 — Aviso

Naranja #f97316 — Crítico

Rojo #ef4444 — Isla

Panel flotante (colapsable) con:

Acierto: XX.X % (grande, color según rango: >90 verde, 70–90 amarillo,
<70 rojo).

Desglose en barras horizontales: % de cada severidad.

Lista de zones: cada una con área y centroide; clic → mueve la cámara al
centroide y resalta la zona.

7.4 Tema visual
Paleta (CSS custom properties en :root):

text
--bg-900: #120e1c;
--bg-800: #1a1625;
--bg-700: #241b35;
--bg-600: #2f2442;
--surface: #2a2038;
--border: #3d2f52;
--text-100: #f4f1fa;
--text-300: #c9bfe0;
--text-500: #8d7fa8;
--accent: #8b5cf6;
--accent-hover: #a855f7;
--accent-gradient: linear-gradient(135deg, #8b5cf6 0%, #c084fc 100%);
--success: #22c55e;
--warn: #eab308;
--critical: #f97316;
--island: #ef4444;
Uso:

Fondo general --bg-900.

Paneles y tarjetas --bg-800 / --bg-700.

Headers de acordeón y botón primario con --accent-gradient.

Bordes --border, textos --text-100/--text-300/--text-500.

Gradientes sutiles también en hover de tarjeta de galería (opacidad 8–12 %).

No se usan sombras duras ni colores neón. Todo sutil.

8. Fases del proyecto
Cada fase = un prompt independiente al agente.
El agente debe detenerse al finalizar la fase y esperar validación.
Se pueden pedir ajustes sobre la fase antes de pasar a la siguiente.

Fase 0 — Setup del proyecto y despliegue
Objetivo: esqueleto funcional desplegado en GitHub Pages.

Tareas

npm create vite@latest . -- --template vanilla-ts (o equivalente manual).

tsconfig.json con strict: true, noUnusedLocals, noUnusedParameters,
noFallthroughCasesInSwitch.

vite.config.ts con base: '/Visor3D_3mf/' (necesario para Pages en
subruta).

index.html con <div id="app"> y CSS base importado.

src/app.css con las variables del tema (sección 7.4) y reset mínimo.

Layout inicial: header, tabs (solo Prepare/Preview/Project, las otras
deshabilitadas), contenedor principal vacío, footer.

Instalar three y @types/three.

Crear .github/workflows/deploy.yml:

Trigger: push a main + workflow_dispatch.

Pasos: checkout → setup-node 20 → npm ci → npm run build → upload
artifact dist → actions/deploy-pages.

Permisos: pages: write, id-token: write.

environment: github-pages.

Crear README.md mínimo con instrucciones de desarrollo y despliegue.

Definition of Done

npm run dev levanta la app en local y se ve el layout con el tema oscuro
morado.

npm run build termina sin errores ni warnings de TS.

Push a main → la Action corre → la URL de Pages sirve la app con el layout.

Las tabs Device y Calibration se ven deshabilitadas con tooltip.

No hay código de visor 3D ni de análisis todavía.

Fase 1 — Visor 3D mínimo con carga local
Objetivo: cargar un .3mf local y verlo en el canvas con OrbitControls.

Tareas

src/viewer/viewer.ts:

Clase Viewer con scene, camera, renderer, controls.

Fondo --bg-900, renderer.setPixelRatio(Math.min(devicePixelRatio, 2)).

Luces: AmbientLight (0.5) + DirectionalLight (1.0) desde (5, 10, 7).

OrbitControls con enableDamping: true.

Método frameObject(object3D) que ajusta cámara y controls.target al
Box3 del objeto.

Método dispose() que libera geometrías/materiales y listeners.

src/viewer/loaders.ts:

loadFromFile(file: File): Promise<THREE.Group> usando
ThreeMFLoader.parse(await file.arrayBuffer()).

loadFromUrl(url: string): Promise<THREE.Group> usando
ThreeMFLoader.load(url).

src/ui/drag-drop.ts:

Zona de drop sobre el canvas: arrastrar .3mf → carga.

También botón "Abrir modelo local" en el header que abre <input type="file" accept=".3mf">.

Validación: extensión .3mf; si no, toast de error.

Integración en main.ts: al cargar, viewer.frameObject(group) y se
muestra un toast "Modelo cargado".

Estado de carga: overlay con spinner mientras se parsea.

Definition of Done

Arrastrar un .3mf al canvas lo muestra centrado y encuadrado.

Se puede orbitar, hacer zoom y pan.

El botón "Abrir modelo local" funciona igual que el drag & drop.

Modelos de hasta ~50 MB se cargan en < 5 s en un portátil moderno.

Al cargar un segundo modelo, el primero se libera correctamente (sin fugas
visibles de memoria).

Errores de parseo muestran un toast legible.

Fase 2 — Galería y workflow de models.json
Objetivo: el portfolio muestra los modelos del repo y permite abrirlos.

Tareas

Crear carpeta models/ con un .3mf de ejemplo (o vacía con .gitkeep).

scripts/generate-models-json.mjs:

Recorre models/*.3mf (no recursivo, ignora thumbs/).

Para cada archivo, calcula sha256, sizeBytes, addedAt (mtime) y
comprueba si existe models/thumbs/<id>.png.

Escribe models.json en la raíz con el esquema de la sección 5.1.

.github/workflows/update-models.yml:

Trigger: push a main con cambios en models/**.

Pasos: checkout → setup-node 20 → ejecutar generate-models-json.mjs →
commitear models.json si cambió (con git diff --quiet guard) →
push.

Nota: este workflow no despliega; el deploy lo hace deploy.yml
cuando el push del models.json actualizado llegue a main.

src/ui/gallery.ts:

fetch('/Visor3D_3mf/models.json') (o ruta relativa según base).

Renderiza una cuadrícula de tarjetas: thumbnail (o placeholder), nombre,
tamaño formateado (KB/MB), fecha relativa ("hace 2 días").

Clic en tarjeta → loadFromUrl(model.file) → viewer.frameObject().

Estado vacío: "Aún no hay modelos en el portfolio. Arrastra uno para
probarlo."

index.html / main.ts: la galería se muestra en la vista inicial (antes
de cargar ningún modelo). Al cargar un modelo, se reemplaza por el visor
3D, con un botón "← Volver a la galería" en el header.

Definition of Done

Al añadir un .3mf a models/ y hacer push, la Action actualiza
models.json y tras el deploy aparece la tarjeta en la galería.

El clic en una tarjeta carga el modelo en el visor y encuadra la cámara.

El botón "Volver a la galería" restaura la vista de tarjetas.

Si models/ está vacía o models.json falla, la galería muestra el estado
vacío sin romperse.

Fase 3 — Motor de análisis (Worker): ángulos
Objetivo: calcular el porcentaje de acierto por ángulos en un Worker sin
congelar la UI.

Tareas

src/analysis/types.ts: tipos de la sección 5.3 + AnalysisInput,
AnalysisResult, Severity, CriticalZone.

src/analysis/angles.ts:

computeNormalsAndSeverity(positions, indices, thresholds) → devuelve
{ faceSeverity: Uint8Array, faceAreas: Float32Array, totalArea: number }.

Implementa exactamente el algoritmo de la sección 6.1 y 6.2.

Rendimiento: sin asignaciones por triángulo en el bucle caliente
(prealocar arrays, evitar new Vector3 dentro del loop; usar variables
locales).

src/analysis/scoring.ts:

computeSuccess(faceAreas, faceSeverity) → { successPct, breakdown }
según la sección 6.4 (sin islas todavía; islandPct = 0).

src/analysis/analysis.worker.ts:

self.onmessage: recibe { input: AnalysisInput } (con positions e
indices transferidos).

Ejecuta computeNormalsAndSeverity + computeSuccess.

Responde { result: AnalysisResult } transfiriendo faceSeverity.

Envuelto en try/catch → responde { error: string } si algo falla.

src/analysis/client.ts (hilo principal):

AnalysisClient que envuelve al Worker: analyze(geometry, thresholds)
devuelve Promise<AnalysisResult>.

Extrae positions e indices del BufferGeometry del modelo cargado.

Crea un Worker nuevo o reutiliza uno persistente (recomendado:
reutilizar, cerrar en dispose).

Integración: tras cargar un modelo, se lanza el análisis. Mientras corre,
se muestra "Analizando…" en el header. Al terminar, se muestra el
successPct con color según rango (verde >90, amarillo 70–90, rojo <70) y
se loguea el desglose en consola (la UI completa llega en Fase 4 y 5).

Definition of Done

Al cargar un .3mf, el análisis se ejecuta en el Worker (comprobar en
DevTools → Sources → Workers) y la UI permanece fluida (orbitar mientras
analiza no se congela).

El porcentaje mostrado coincide con el cálculo manual para al menos 3
modelos de prueba (uno con voladizos claros, uno sin ellos, uno con islas
evidentes).

Modelos de ~500k triángulos analizan en < 2 s.

Tests unitarios (Vitest) de angles.ts y scoring.ts con casos triviales
(un cubo, un plano horizontal boca abajo, un plano vertical).

Fase 4 — Islas, scoring completo y mapa de calor
Objetivo: detección de islas, scoring final y coloreado de la malla.

Tareas

src/analysis/islands.ts:

detectIslands(positions, indices, faceSeverity, baseZ, thresholds):

Construye el grafo de adyacencia con Map<number, number[]> usando
edgeKey = min * N + max.

BFS multi-source desde caras semilla (tocan baseZ o severity === 0).

Componentes conexas de caras no visitadas con severity >= 1 →
CriticalZone[].

Devuelve { islandFaces: Set<number>, zones: CriticalZone[] }.

baseZ: mínimo Z global de la malla, calculado con un pass previo.

Marca faceSeverity[i] = 3 para caras de isla.

Integrar islas en analysis.worker.ts:

Calcular baseZ, ejecutar detectIslands, recalcular breakdown con
islandPct, reescribir faceSeverity.

Devolver zones en AnalysisResult.

src/viewer/heatmap.ts:

applyHeatmap(mesh, faceSeverity, palette):

Crea un BufferAttribute de colores por vértice (Float32Array de
3 × position.count) replicando el color de la cara a sus 3 vértices.

Sustituye el material original por MeshStandardMaterial({ vertexColors: true, flatShading: true }).

Guarda referencia al material original para poder restaurarlo.

removeHeatmap(mesh): restaura el material original.

Paleta: [safe, warn, critical, island] con los hex de la sección 7.3.

UI mínima en Preview:

Al terminar el análisis, aplicar heatmap y mostrar leyenda flotante
(sección 7.3).

Panel colapsable con successPct, barras de desglose y lista de zones.

Clic en una zona → anima cámara al centroide + resalta temporalmente
(escala 1.1 y vuelta).

Toggle "Ver heatmap" en el header de Preview para activar/desactivar el
coloreado (sin recalcular).

Definition of Done

El mapa de calor es visible y coherente: caras horizontales hacia abajo en
rojo/naranja, paredes verticales en verde.

Los modelos con islas evidentes (ej. una figura con un brazo flotante)
muestran esas caras en rojo y aparecen en la lista de zones.

El successPct baja coherentemente al añadir islas.

El toggle de heatmap funciona sin lag perceptible.

Tests de islands.ts con mallas sintéticas: esfera (sin islas), dos cubos
separados (una isla = el cubo superior si no toca la base), voladizo en L.

Fase 5 — Panel de configuración tipo Bambu Studio + presets
Objetivo: réplica exhaustiva de la UI con parámetros en español y presets
con herencia.

Tareas

presets/base.json, presets/a1mini.json, presets/pla_basic.json,
presets/petg_basic.json con los campos de la sección 5.2 y 7.2.

src/presets/schema.ts: tipos Preset, ResolvedPreset, PresetField
(con id, labelEs, technicalKey, type, min, max, step,
options?, affectsAnalysis: boolean).

src/presets/loader.ts:

loadPresets(baseUrl): Promise<Map<string, Preset>>.

resolvePreset(id, presets): ResolvedPreset con herencia.

applyOverrides(resolved, overrides) y saveOverrides(presetId, overrides)
a localStorage.

src/ui/settings-panel.ts:

Renderiza los acordeones de la sección 7.2 con los campos del
PresetField correspondiente.

Cada campo: label en español + (technical_key) en gris tenue + control
(input[type=number], input[type=range], select, checkbox).

Los campos marcados affectsAnalysis: true disparan el re-análisis
debounced.

Botón "Restablecer preset" → limpia overrides del localStorage para ese
preset y recarga.

src/ui/tabs.ts: gestión de las tabs Prepare / Preview / Project
con el contenido asociado. Mantener estado al cambiar de tab (no perder el
modelo cargado).

Vista Project: tarjeta con nombre del proyecto (input editable, persiste
en localStorage), preset activo resuelto (acordeón de solo lectura o
editable), botón "Exportar preset" (descarga JSON resuelto con overrides) y
"Resetear overrides".

Integración: al cargar un modelo, aplicar el preset activo
(por defecto pla_basic) y lanzar análisis con sus umbrales.

Definition of Done

Los acordeones se ven y funcionan con los nombres en español exactos de la
sección 7.2.

Cambiar analysis.warnAngleDeg de 50 a 40 actualiza el porcentaje de acierto
en < 500 ms (debounced).

Cambiar sparse_infill_density (campo que no afecta al análisis) no
dispara re-análisis.

Cambiar de preset en Project recarga todos los campos y re-analiza.

Los overrides persisten al recargar la página.

"Exportar preset" descarga un JSON válido con todos los campos resueltos.

Fase 6 — Thumbnails con Playwright en el workflow
Objetivo: cada modelo del portfolio tiene su thumbnail generado en CI.

Tareas

scripts/render-thumbnails.mjs:

Usa playwright + chromium.

Carga una página "headless render" (/render.html o similar) que
importa Three.js y ThreeMFLoader desde el propio bundle.

Para cada .3mf en models/ (ignorando thumbs/):

Abre la página con ?model=<file>.

Espera a window.__modelReady === true (la página lo setea tras
frameObject).

page.screenshot({ path: 'models/thumbs/<id>.png', type: 'png' }) con
viewport 512×512.

Si falla (timeout 30 s) → genera placeholder usando un canvas 2D con
icono de cubo y texto "Sin vista previa" → models/thumbs/<id>.png.

Loguea un resumen por modelo (ok / fallback).

Añadir playwright como devDependency.

Actualizar .github/workflows/update-models.yml:

Instala Playwright + Chromium (npx playwright install chromium).

Ejecuta generate-models-json.mjs después de render-thumbnails.mjs
(para que models.json refleje qué thumbs existen).

Commit de models.json + models/thumbs/*.png si hay cambios.

Considerar caché de Playwright entre runs para acelerar.

src/ui/gallery.ts: usar model.thumb si no es null; si es null,
placeholder CSS (cubo dibujado con gradiente morado).

Definition of Done

Al añadir un .3mf a models/ y hacer push, el workflow genera su PNG en
models/thumbs/ y aparece en la galería tras el deploy.

Un modelo deliberadamente corrupto o que no cargue no rompe el workflow: se
genera placeholder y el resto de thumbs se generan igual.

El tiempo total del workflow no supera ~5 min para 10 modelos.

Fase 7 — Pulido UI/UX
Objetivo: que la app se sienta terminada.

Tareas

Estados de carga: spinners, skeletons en la galería, barra de progreso
de carga del .3mf (con xhr.onprogress en loadFromUrl).

Toasts: sistema centralizado (src/ui/toast.ts) con tipos
info/success/warn/error, auto-cierre 4 s, apilables, accesibles
(role="status").

Tooltips en parámetros con explicación breve en español (por ejemplo,
"Altura de capa: grosor de cada capa. 0.2 mm es el equilibrio calidad/tiempo").
Se añade descriptionEs a PresetField.

Responsive: layout de una columna en < 900 px (panel arriba, canvas
abajo), galería en grid auto-fit.

Accesibilidad:

Contraste AA en textos.

Foco visible en controles.

aria-label en iconos y botones sin texto.

Navegación por teclado en acordeones y tabs (role="tablist",
aria-selected, aria-controls).

Transiciones: acordeones con grid-template-rows animado o
max-height + opacity; cambio de tab con fade 150 ms; hover de tarjetas
con elevación sutil y box-shadow morado tenue.

Manejo de errores:

Modelo corrupto → toast "No se pudo cargar el modelo: <detalle>".

Worker que falla → toast "El análisis falló" + log en consola.

models.json no encontrado → estado vacío con reintento.

Persistencia de UI: última tab abierta, último modelo cargado desde
galería (no el local), preset activo — todo en localStorage con prefijo
visor3d:.

README final: descripción, cómo añadir modelos, cómo cambiar presets,
cómo desplegar, límites conocidos.

Definition of Done

Lighthouse móvil ≥ 90 en Performance y Accessibility sobre la home.

No hay saltos de layout al cargar.

Todo toast es legible y se cierra solo.

La app funciona en Chrome, Firefox y Safari recientes.

README permite a un tercero añadir un modelo al portfolio en < 5 min.

9. Notas y advertencias para el agente
Sobre el despliegue en GitHub Pages
El repo vive en /<repo>/, no en /. Todas las rutas de assets
(models.json, models/, presets/, thumbnails) deben construirse con
import.meta.env.BASE_URL (Vite lo inyecta). Nunca uses / como raíz.

El workflow deploy.yml solo publica dist/. Los archivos de models/ y
presets/ deben copiarse a dist/ (Vite los sirve si están en public/ o
se copian con un plugin). Decisión recomendada: mover models/ y
presets/ a public/models/ y public/presets/ en el repo, para que Vite
los copie a dist/ automáticamente. Si prefieres mantenerlos en raíz,
añade un paso de copia en el workflow.

Sobre el Worker y Vite
Importa el Worker con import AnalysisWorker from './analysis.worker?worker'
y luego new AnalysisWorker(). Vite lo empaqueta como chunk separado.

Para transferir Float32Array/Uint32Array sin copia, pásalos en el segundo
argumento de postMessage: worker.postMessage({ input }, [positions.buffer, indices.buffer]).

Ojo: una vez transferido, el buffer original queda "detached" en el hilo
principal. Si necesitas re-analizar el mismo modelo, guarda una copia o
vuelve a leer la geometría del BufferGeometry.

Sobre la geometría de Three.js
ThreeMFLoader devuelve un THREE.Group. Para el análisis hay que recorrer
hijos, quedarse con los THREE.Mesh y concatenar sus geometrías (o
analizarlas por separado y agregar resultados). Recomendación: fusionar
con BufferGeometryUtils.mergeGeometries antes de analizar, para simplificar
el algoritmo de islas.

Las posiciones pueden estar en position.array como Float32Array; los
índices pueden no existir (geometría no indexada). Maneja ambos casos:
si no hay índice, genera uno secuencial [0, 1, 2, ...].

Sobre el scoring y los umbrales
Los valores 45° / 50° son por defecto para PLA básico en A1 Mini. No los
hardcodees fuera de los presets; el análisis debe leer thresholds del
preset activo.

El usuario puede querer umbrales distintos para PETG u otros materiales; por
eso los presets con herencia son clave.

Sobre el workflow de thumbnails
Playwright en CI puede ser frágil. Envuelve cada render en try/catch con
timeout de 30 s y fallback a placeholder. Nunca hagas que el workflow
falle por un modelo individual.

La página headless debe setear window.__modelReady = true después de
frameObject y de un requestAnimationFrame extra (para que el render se
pinte antes del screenshot).

Sobre el rendimiento del análisis
Evita new THREE.Vector3() dentro de bucles por triángulo. Trabaja con
componentes (x, y, z) en variables locales y Math.sqrt / Math.asin.

El grafo de adyacencia con Map<number, number[]> es O(F log F); para
modelos de >1M de triángulos considera Uint32Array + counting sort. No es
necesario en Fase 4, pero déjalo documentado en islands.ts.

10. Criterios globales de éxito del proyecto
Al terminar las 8 fases, el proyecto debe cumplir:

La galería pública lista todos los .3mf en models/ con thumbnail,
nombre, tamaño y fecha.

Clic en una tarjeta carga el modelo en el visor 3D y ejecuta el análisis.

Drag & drop local de un .3mf funciona sin subir el archivo a ningún sitio.

El análisis devuelve porcentaje de acierto, desglose por severidad, mapa de
calor por cara y lista de zonas críticas.

Los parámetros de impresión se muestran con nombres en español de Bambu
Studio y afectan al análisis los que corresponden.

Los presets se cargan desde JSON con herencia y el usuario puede
sobrescribirlos y persistirlos.

La app está desplegada en GitHub Pages vía Actions y se actualiza sola al
hacer push.

El tema oscuro morado con gradientes sutiles es consistente en toda la app.

El Worker ejecuta el análisis sin congelar la UI.

Un modelo de 500k triángulos se analiza en < 2 s y se renderiza con
heatmap a ≥ 30 fps.

text

---

Con esto tienes el plan completo en un solo `.md`. Cópialo a `PLAN.md` en la raíz del repo y, cuando quieras, te escribo el **prompt concreto de la Fase 0** para pegárselo al agente directamente (con el contexto mínimo y las instrucciones de "no adelantes fases"). ¿Lo hacemos?


### Fase 8 — Simulación de soportes

**Objetivo**: a partir de las regiones de voladizo e islas detectadas en la
Fase 4, generar geometría de soporte y visualizarla en el visor. El usuario
puede elegir el tipo de soporte, ajustar sus parámetros y ver el resultado
antes de imprimir.

**Alcance**

- Tipos implementados: **Lineal (columnas)** y **Árbol (tree)**. Los tipos
  *Aletas (fins)* y *Espacio negativo* quedan como "próximamente" en la UI
  (deshabilitados con tooltip), documentados en el README.
- Se añade una nueva sección **"Soportes"** en el panel de settings de
  *Prepare*, debajo de la sección *Soporte* existente.
- Los soportes se muestran en el visor con un material distinto al del
  modelo (translúcido o color distinto) y se pueden ocultar/mostrar con un
  toggle.
- Los soportes **no** se analizan como parte del modelo: el mapa de calor y
  el scoring del modelo original no cambian. Son una capa visual adicional.

**Tareas**

1. **UI — Sección "Soportes" en el panel de settings**
   - Selector de tipo (`support_sim_type`):
     - `none` — Sin simulación
     - `linear` — Lineal (columnas)
     - `tree` — Árbol
     - `fins` — Aletas *(deshabilitado, tooltip "Próximamente")*
     - `negative` — Espacio negativo *(deshabilitado, tooltip "Próximamente")*
   - Parámetros comunes:
     - `support_threshold_angle` (reutiliza el del preset; default 50°)
     - `support_density` (slider 5–30 %, default 15 %)
     - `support_interface_layers` (input 0–5, default 2) — capas de interfaz
       (las que tocan el modelo)
   - Parámetros específicos de lineal:
     - `support_pattern`: `grid` | `zigzag` | `snug` (select)
     - `support_wall_loops`: 0–3 (default 1)
   - Parámetros específicos de árbol:
     - `tree_branch_diameter`: 1–5 mm (default 2.5)
     - `tree_angle`: 10–45° (default 30°) — ángulo de inclinación de las ramas
   - Toggle "Mostrar soportes" (checkbox, default `true` cuando hay
     soportes generados).
   - Botón "Generar soportes" (o generación automática al cambiar
     parámetros, debounced 500 ms, igual que el análisis).

2. **Worker de generación de soportes**
   - Nuevo módulo `src/analysis/supports.worker.ts`, independiente del
     `analysis.worker.ts`.
   - Entrada (`SupportsInput`):
     - `positions`, `indices` del modelo (transferidos, con copia de
       seguridad en el hilo principal para poder re-analizar).
     - `faceSeverity` del análisis (para identificar voladizos e islas).
     - `baseZ` (mínimo Z global).
     - `type`: `'linear' | 'tree'`.
     - `params`: objeto con los parámetros del apartado anterior.
   - Salida (`SupportsResult`):
     - `positions`, `indices`, `normals` de la malla de soportes (nueva
       geometría).
     - `supportFaceCount`: número de triángulos generados.
     - `estimatedVolume`: volumen aproximado del soporte en cm³ (útil para
       estimar tiempo/material).
     - `durationMs`.

3. **Algoritmo lineal (columnas)**
   - **Agrupación de voladizos**: tomar las caras con
     `faceSeverity === 2 || faceSeverity === 3` (críticas e islas). Agrupar
     por **componentes conexas** usando el grafo de adyacencia que ya
     tienes de la Fase 4 (`islands.ts`). Cada componente es una "región de
     voladizo" candidata.
   - **Proyección al suelo**: para cada región, calcular su AABB
     (`minX, maxX, minY, maxY, minZ`). El soporte debe ir desde `baseZ`
     hasta `minZ` de la región (o hasta `maxZ` de la región si la región
     está "boca abajo" y hay que soportarla desde abajo).
   - **Generación de columnas**: dentro del AABB, generar una rejilla de
     columnas con espaciado `density` (p. ej. 2 mm) y sección
     `wall_loops` × `line_width` (p. ej. 1 × 0.42 = 0.42 mm). Cada columna
     es un prisma vertical que va desde `baseZ` hasta la altura de la
     región. Para `pattern = grid`, alternar orientación (0° / 90°) entre
     columnas adyacentes. Para `zigzag`, una sola dirección con zigzag.
   - **Interfaz**: añadir `support_interface_layers` capas horizontales
     (planos finos) en la parte superior de cada columna, tocando el
     voladizo. Se modelan como discos o rectángulos planos.
   - **Fusión**: las columnas + interfaces se fusionan en un único
     `BufferGeometry` (sin booleanas, solo concatenación; los solapes no
     importan visualmente).
   - Rendimiento: el algoritmo es O(R × C) donde R = número de regiones y
     C = columnas por región. Para 50 regiones y 100 columnas cada una,
     son ~5000 prismas → ~60k triángulos, perfectamente manejable.

4. **Algoritmo árbol (tree)**
   - **Puntos de anclaje**: para cada región de voladizo, muestrear puntos
     de la superficie (uno cada ~2 mm²) → conjunto de puntos a soportar
     `P = {p1, p2, ...}`.
   - **Agrupación por proximidad**: clusterizar `P` con un radio de
     ~10 mm (DBSCAN ligero o union-find). Cada cluster se convierte en una
     "rama" que nace de la base.
   - **Generación de tronco**: para cada cluster, calcular el centroide
     proyectado al suelo (`baseZ`) → punto de nacimiento del tronco. El
     tronco es un cilindro vertical de diámetro `tree_branch_diameter` que
     sube hasta una altura `h = minZ del cluster`.
   - **Generación de ramas**: desde la parte superior del tronco, generar
     ramas cilíndricas (más finas, ~60 % del diámetro del tronco) que
     conectan con cada punto de anclaje. El ángulo de la rama respecto a
     la vertical debe ser ≤ `tree_angle` para que sea imprimible. Si un
     punto está muy lejos del tronco, se genera una rama intermedia.
   - **Fusión de ramas**: las ramas que se cruzan se fusionan
     visualmente (concatenación de geometría; no hace falta booleana).
   - **Interfaz**: igual que en lineal, un disco plano en cada punto de
     anclaje.
   - **Simplificación**: para una primera versión, se puede aproximar cada
     rama a un cilindro recto (no hace falta curva de Bézier) y solo
     generar un nivel de ramificación. Si el resultado es visualmente
     aceptable, se deja así; si no, se añade un segundo nivel.
   - Rendimiento: O(P) donde P = número de puntos de anclaje. Para 1000
     puntos → ~50k triángulos. Manejable.

5. **Visualización en el visor**
   - Nueva capa `supportsGroup: THREE.Group` en el `Viewer`, separada del
     `modelGroup`.
   - Material de soportes: `MeshStandardMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.55, depthWrite: false })`
     — morado translúcido para distinguirlo del modelo. `flatShading: true`.
   - Toggle "Mostrar soportes" en el header de *Preview* (checkbox) que
     hace `supportsGroup.visible = !visible`.
   - Al cambiar de tipo o parámetros, se libera la geometría anterior
     (`dispose()`) y se genera la nueva.
   - Los soportes **no** participan en el heatmap ni en el scoring.

6. **UI de resultados de soportes**
   - En el panel flotante de *Preview*, añadir una sección "Soportes":
     - Tipo activo.
     - Número de triángulos generados.
     - Volumen estimado (cm³) y peso aproximado (g, asumiendo densidad
       del PLA 1.24 g/cm³).
     - Tiempo estimado de impresión: `volumen / max_volumetric_speed` +
       overhead (estimación muy rough, con disclaimer "estimación
       aproximada").
   - Si el tipo es `none`, la sección muestra "Sin simulación de soportes".

7. **Persistencia**
   - El tipo y parámetros de soporte se guardan en `localStorage` bajo
     `visor3d:support-sim` (separado de los overrides del preset).
   - Se aplican automáticamente al cargar un modelo nuevo.

**Definition of Done**

- En *Prepare*, la sección "Soportes" aparece con el selector de tipo y
  parámetros. Los tipos `fins` y `negative` se ven deshabilitados con
  tooltip.
- Al seleccionar `linear` y pulsar "Generar soportes" (o cambiar un
  parámetro), se generan columnas que van desde la base hasta las zonas de
  voladizo. Son visibles en el visor en morado translúcido.
- Al seleccionar `tree`, se generan troncos + ramas que conectan las zonas
  de voladizo con la base. Visualmente se distingue de `linear`.
- El toggle "Mostrar soportes" oculta/muestra la capa sin regenerar.
- Cambiar `support_density` de 15 % a 30 % duplica visualmente el número
  de columnas (en `linear`) o la densidad de ramas (en `tree`).
- El panel de resultados muestra volumen y tiempo estimado, coherentes al
  cambiar de tipo.
- La generación de soportes corre en un Worker (DevTools → Workers) y la
  UI no se congela.
- Un modelo de 500k triángulos genera soportes en < 3 s.
- Al cargar un modelo nuevo o cambiar de preset, los soportes se regeneran
  automáticamente con los parámetros guardados.
- Tests unitarios de `supports/linear.ts` y `supports/tree.ts` con mallas
  sintéticas: un cubo elevado (debe generar columnas), un voladizo en L
  (debe generar soporte en la zona crítica), una esfera (no debe generar
  soportes si no hay voladizos > umbral).

**Notas para el agente**

- La malla de soportes puede tener solapes internos (columnas que se
  cruzan, ramas que se tocan). **No** hace falta hacer booleanas para
  visualización; basta con concatenar geometrías. Si en el futuro se
  quiere exportar a STL, ahí sí habría que limpiar con `manifold-3d`.
- El algoritmo `tree` es el más complejo. Si en la primera iteración no
  queda bien, se puede simplificar a "un tronco por cluster, una rama
  recta por punto de anclaje" y dejar la mejora para una fase posterior.
- Los umbrales de voladizo (`support_threshold_angle`) deben leerse del
  preset activo, no hardcodearse. Si el usuario cambia el ángulo en
  *Soporte* (sección existente de la Fase 5), la simulación de soportes
  debe recalcularse con el nuevo umbral.
- Cuidado con la memoria: liberar siempre las geometrías anteriores antes
  de generar las nuevas (`geometry.dispose()`), y no acumular
  `supportsGroup.children` sin limpiar.