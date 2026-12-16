import './app.css';
import * as THREE from 'three';
import { Viewer } from './viewer/viewer';
import { loadFromFile, loadFromUrl } from './viewer/loaders';
import { applyHeatmap, removeHeatmap, HEATMAP_PALETTE } from './viewer/heatmap';
import { openModelPicker, setupDragDrop } from './ui/drag-drop';
import { Gallery, type ModelEntry } from './ui/gallery';
import { showToast } from './ui/toast';
import { SettingsPanel } from './ui/settings-panel';
import { Tabs, type TabId } from './ui/tabs';
import { joinUrl } from './utils/url';
import {
  AnalysisClient,
  mergeObjectGeometryWithParts,
  type MergedGeometryPart,
} from './analysis/client';
import { DEFAULT_THRESHOLDS, type AnalysisResult } from './analysis/types';
import {
  applyOverrides,
  clearOverrides,
  flattenPresetValues,
  loadOverrides,
  loadPresets,
  presetThresholds,
  resolvePreset,
  saveOverrides,
} from './presets/loader';
import {
  ALL_FIELDS,
  DEFAULT_PRESET_ID,
  PRESET_IDS,
  type Preset,
  type PresetField,
  type PresetValue,
  type PresetValues,
  type ResolvedPreset,
} from './presets/schema';

const APP_VERSION = '0.7.0';
const REPO_URL = 'https://github.com/DevNico04/Visor3D_3mf';
const BASE_URL = import.meta.env.BASE_URL;
const ACTIVE_PRESET_KEY = 'visor3d:activePreset';
const PROJECT_NAME_KEY = 'visor3d:projectName';
const LAST_TAB_KEY = 'visor3d:lastTab';
const LAST_MODEL_KEY = 'visor3d:lastModel';
const REANALYSIS_DELAY_MS = 300;

interface TabDef {
  id: string;
  label: string;
  disabled?: boolean;
}

const TABS: TabDef[] = [
  { id: 'prepare', label: 'Prepare' },
  { id: 'preview', label: 'Preview' },
  { id: 'project', label: 'Project' },
  { id: 'device', label: 'Device', disabled: true },
  { id: 'calibration', label: 'Calibration', disabled: true },
];

function buildLayout(): string {
  return `
    <header class="app-header">
      <span class="app-brand">
        <span class="app-brand__mark" aria-hidden="true"></span>
        Visor3D_3mf
      </span>
      <button class="btn" id="back-to-gallery" type="button" hidden>← Volver a la galería</button>
      <span class="app-header__spacer"></span>
      <span class="analysis-status" id="analysis-status" role="status" hidden></span>
      <button class="btn" id="load-preset" type="button">Cargar preset</button>
      <button class="btn btn--primary" id="open-local" type="button">Abrir modelo local</button>
    </header>

    <nav class="app-tabs" role="tablist" aria-label="Vistas de la aplicación">
      ${TABS.map(
        (tab, i) => `
        <button
          class="tab${i === 0 ? ' is-active' : ''}"
          role="tab"
          id="tab-${tab.id}"
          aria-controls="${tab.id === 'project' ? 'project-view' : 'workspace'}"
          aria-selected="${i === 0 ? 'true' : 'false'}"
          ${tab.disabled ? 'disabled title="No disponible en modo web" aria-disabled="true"' : ''}
          data-tab="${tab.id}"
        >${tab.label}</button>`,
      ).join('')}
    </nav>

    <main class="app-main">
      <section class="gallery-view" id="gallery-view" aria-label="Galería de modelos"></section>

      <div class="workspace" id="workspace" role="tabpanel" aria-labelledby="tab-prepare" hidden>
        <aside class="settings-pane" id="settings-panel" aria-label="Configuración de impresión"></aside>
        <div class="viewer-host" id="viewer-host">
          <div class="drop-overlay" aria-hidden="true">Suelta el archivo .3mf aquí</div>
          <div class="loading-overlay" id="loading-overlay" role="status" aria-live="polite" hidden>
            <span class="spinner" aria-hidden="true"></span>
            <span>Cargando modelo…</span>
            <div
              class="loading-progress"
              id="loading-progress"
              role="progressbar"
              aria-label="Progreso de carga del modelo"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow="0"
              hidden
            >
              <span class="loading-progress__fill" id="loading-progress-fill"></span>
            </div>
          </div>
          <div class="heatmap-legend" id="heatmap-legend" hidden>
            <span><i style="background:#22c55e"></i>Seguro</span>
            <span><i style="background:#eab308"></i>Aviso</span>
            <span><i style="background:#f97316"></i>Crítico</span>
            <span><i style="background:#ef4444"></i>Isla</span>
          </div>
          <div class="viewer-toolbar" id="viewer-toolbar" hidden>
            <label class="heatmap-toggle">
              <input type="checkbox" id="heatmap-toggle" checked />
              Ver heatmap
            </label>
          </div>
          <aside class="results-panel" id="results-panel" hidden aria-label="Resultados del análisis">
            <button
              class="results-panel__header"
              id="results-toggle"
              type="button"
              aria-expanded="true"
              aria-controls="results-panel-body"
            >
              <span>Resultados</span>
              <span class="results-panel__chevron" aria-hidden="true">▾</span>
            </button>
            <div class="results-panel__body" id="results-panel-body">
              <div class="results-pct" id="results-pct">—</div>
              <div class="results-bars" id="results-bars"></div>
              <div class="results-zones" id="results-zones"></div>
            </div>
          </aside>
        </div>
      </div>

      <section class="project-view" id="project-view" role="tabpanel" aria-labelledby="tab-project" hidden>
        <div class="project-card">
          <h2 class="project-card__title">Proyecto</h2>
          <div class="project-row">
            <label class="project-row__label" for="project-name">Nombre del proyecto</label>
            <input class="project-input" id="project-name" type="text" autocomplete="off" />
          </div>
          <div class="project-row">
            <label class="project-row__label" for="preset-select">Preset activo</label>
            <select class="project-input" id="preset-select"></select>
          </div>
          <div class="project-actions">
            <button class="btn btn--primary" id="export-preset" type="button">Exportar preset</button>
            <button class="btn" id="reset-overrides" type="button">Resetear overrides</button>
          </div>
          <h3 class="project-card__subtitle">Preset resuelto</h3>
          <dl class="resolved-list" id="resolved-list"></dl>
        </div>
      </section>
    </main>

    <footer class="app-footer">
      <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">Repositorio en GitHub</a>
      <span>v${APP_VERSION}</span>
    </footer>
  `;
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // sin almacenamiento: el valor solo vive en memoria
  }
}

function init(): void {
  const app = document.querySelector<HTMLElement>('#app');
  if (!app) return;

  app.innerHTML = buildLayout();

  const galleryView = app.querySelector<HTMLElement>('#gallery-view')!;
  const workspace = app.querySelector<HTMLElement>('#workspace')!;
  const settingsContainer = app.querySelector<HTMLElement>('#settings-panel')!;
  const projectView = app.querySelector<HTMLElement>('#project-view')!;
  const viewerHost = app.querySelector<HTMLElement>('#viewer-host')!;
  const loadingOverlay = app.querySelector<HTMLElement>('#loading-overlay')!;
  const loadingProgress = app.querySelector<HTMLElement>('#loading-progress')!;
  const loadingProgressFill = app.querySelector<HTMLElement>('#loading-progress-fill')!;
  const openButton = app.querySelector<HTMLButtonElement>('#open-local')!;
  const loadPresetButton = app.querySelector<HTMLButtonElement>('#load-preset')!;
  const backButton = app.querySelector<HTMLButtonElement>('#back-to-gallery')!;
  const analysisStatus = app.querySelector<HTMLElement>('#analysis-status')!;
  const legendEl = app.querySelector<HTMLElement>('#heatmap-legend')!;
  const toolbarEl = app.querySelector<HTMLElement>('#viewer-toolbar')!;
  const panelEl = app.querySelector<HTMLElement>('#results-panel')!;
  const panelToggle = app.querySelector<HTMLButtonElement>('#results-toggle')!;
  const panelBody = app.querySelector<HTMLElement>('#results-panel-body')!;
  const pctEl = app.querySelector<HTMLElement>('#results-pct')!;
  const barsEl = app.querySelector<HTMLElement>('#results-bars')!;
  const zonesEl = app.querySelector<HTMLElement>('#results-zones')!;
  const heatmapToggle = app.querySelector<HTMLInputElement>('#heatmap-toggle')!;
  const projectNameInput = app.querySelector<HTMLInputElement>('#project-name')!;
  const presetSelect = app.querySelector<HTMLSelectElement>('#preset-select')!;
  const exportPresetButton = app.querySelector<HTMLButtonElement>('#export-preset')!;
  const resetOverridesButton = app.querySelector<HTMLButtonElement>('#reset-overrides')!;
  const resolvedList = app.querySelector<HTMLDListElement>('#resolved-list')!;

  let viewer: Viewer | null = null;
  const analysis = new AnalysisClient();
  let analysisRun = 0;
  let mergedParts: MergedGeometryPart[] = [];
  let lastResult: AnalysisResult | null = null;
  let heatmapEnabled = true;
  let hasModel = false;
  let currentGroup: THREE.Group | null = null;
  let reanalysisTimer = 0;

  // Estado de presets
  let presets = new Map<string, Preset>();
  let activePresetId = readStored(ACTIVE_PRESET_KEY) ?? DEFAULT_PRESET_ID;
  if (!(PRESET_IDS as readonly string[]).includes(activePresetId)) activePresetId = DEFAULT_PRESET_ID;
  let baseResolved: ResolvedPreset = {};
  let overrides: PresetValues = {};
  let resolved: ResolvedPreset = {};

  const setAnalysisStatus = (state: 'idle' | 'analyzing' | AnalysisResult) => {
    analysisStatus.classList.remove('is-ok', 'is-warn', 'is-bad');
    if (state === 'idle') {
      analysisStatus.hidden = true;
      analysisStatus.textContent = '';
      return;
    }
    analysisStatus.hidden = false;
    if (state === 'analyzing') {
      analysisStatus.textContent = 'Analizando…';
      return;
    }
    const pct = state.successPct;
    analysisStatus.textContent = `Acierto: ${pct.toFixed(1)} %`;
    analysisStatus.title = `Acierto de impresión: ${pct.toFixed(1)} %`;
    analysisStatus.classList.add(pct > 90 ? 'is-ok' : pct >= 70 ? 'is-warn' : 'is-bad');
  };

  const clearHeatmap = () => {
    for (const part of mergedParts) removeHeatmap(part.mesh);
  };

  const applyHeatmapToModel = (result: AnalysisResult) => {
    for (const part of mergedParts) {
      const slice = result.faceSeverity.subarray(part.faceStart, part.faceStart + part.faceCount);
      applyHeatmap(part.mesh, slice, HEATMAP_PALETTE);
    }
  };

  const setHeatmapVisible = (visible: boolean) => {
    heatmapEnabled = visible;
    heatmapToggle.checked = visible;
    if (!lastResult) return;
    if (visible) applyHeatmapToModel(lastResult);
    else clearHeatmap();
  };

  const resetAnalysisUi = () => {
    clearHeatmap();
    mergedParts = [];
    lastResult = null;
    legendEl.hidden = true;
    toolbarEl.hidden = true;
    panelEl.hidden = true;
  };

  const renderResults = (result: AnalysisResult) => {
    const pctClass = result.successPct > 90 ? 'is-ok' : result.successPct >= 70 ? 'is-warn' : 'is-bad';
    pctEl.textContent = `${result.successPct.toFixed(1)} %`;
    pctEl.className = `results-pct ${pctClass}`;
    pctEl.title = 'Porcentaje de acierto de impresión';

    const rows: Array<[string, number, string]> = [
      ['Seguro', result.breakdown.safePct, '#22c55e'],
      ['Aviso', result.breakdown.warnPct, '#eab308'],
      ['Crítico', result.breakdown.criticalPct, '#f97316'],
      ['Isla', result.breakdown.islandPct, '#ef4444'],
    ];
    barsEl.innerHTML = rows
      .map(([label, value, color]) => {
        const width = Math.max(0, Math.min(100, value));
        return `
          <div class="bar-row">
            <span class="bar-row__label">${label}</span>
            <span class="bar-row__track">
              <span class="bar-row__fill" style="width:${width.toFixed(1)}%;background:${color}"></span>
            </span>
            <span class="bar-row__value">${value.toFixed(1)} %</span>
          </div>`;
      })
      .join('');

    const maxZones = 100;
    const shownZones = result.zones.slice(0, maxZones);
    const hiddenZones = result.zones.length - shownZones.length;
    zonesEl.innerHTML =
      result.zones.length === 0
        ? '<p class="zones-empty">Sin islas detectadas.</p>'
        : `<p class="zones-title">Zonas críticas (islas)</p>` +
          shownZones
            .map(
              (zone) => `
            <button class="zone-item" type="button" data-zone="${zone.id}">
              <span class="zone-item__id">Zona ${zone.id + 1}</span>
              <span class="zone-item__meta">${zone.area.toFixed(1)} mm² · ${zone.faceCount} caras</span>
              <span class="zone-item__meta">centro (${zone.centroid.map((c) => c.toFixed(1)).join(', ')})</span>
            </button>`,
            )
            .join('') +
          (hiddenZones > 0
            ? `<p class="zones-empty">… y ${hiddenZones} zonas más.</p>`
            : '');

    for (const button of Array.from(zonesEl.querySelectorAll<HTMLButtonElement>('.zone-item'))) {
      button.addEventListener('click', () => {
        const zone = result.zones[Number(button.dataset.zone)];
        if (!zone || !viewer) return;
        viewer.focusOn(new THREE.Vector3(zone.centroid[0], zone.centroid[1], zone.centroid[2]));
        viewer.pulseCurrent();
      });
    }
  };

  const currentThresholds = () =>
    presets.size > 0 ? presetThresholds(resolved) : DEFAULT_THRESHOLDS;

  const runAnalysis = (group: THREE.Group) => {
    const run = ++analysisRun;
    // El heatmap sustituye la geometría por una copia no indexada; sin vértices
    // compartidos la detección de islas daría un resultado distinto. Se restaura
    // la geometría original antes de fusionar y se vuelve a aplicar al terminar.
    clearHeatmap();
    const merged = mergeObjectGeometryWithParts(group);
    const geometry = merged.geometry;
    mergedParts = merged.parts;
    lastResult = null;
    setAnalysisStatus('analyzing');
    analysis
      .analyze(geometry, currentThresholds())
      .then((result) => {
        geometry.dispose();
        if (run !== analysisRun) return;
        lastResult = result;
        setAnalysisStatus(result);
        if (heatmapEnabled) applyHeatmapToModel(result);
        legendEl.hidden = false;
        toolbarEl.hidden = false;
        panelEl.hidden = false;
        renderResults(result);
        console.log('[análisis] acierto', {
          successPct: Number(result.successPct.toFixed(2)),
          breakdown: result.breakdown,
          zones: result.zones.length,
          totalArea: result.totalArea,
          thresholds: currentThresholds(),
          durationMs: Number(result.durationMs.toFixed(1)),
        });
      })
      .catch((error) => {
        geometry.dispose();
        if (run !== analysisRun) return;
        setAnalysisStatus('idle');
        console.error('[análisis] falló:', error);
        showToast('El análisis falló', 'error');
      });
  };

  const scheduleReanalysis = () => {
    window.clearTimeout(reanalysisTimer);
    reanalysisTimer = window.setTimeout(() => {
      if (currentGroup) runAnalysis(currentGroup);
    }, REANALYSIS_DELAY_MS);
  };

  const renderProject = () => {
    presetSelect.replaceChildren();
    for (const preset of presets.values()) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = `${preset.name} (${preset.id})`;
      presetSelect.appendChild(option);
    }
    presetSelect.value = activePresetId;
    presetSelect.disabled = presets.size === 0;

    resolvedList.replaceChildren();
    const keys = Object.keys(resolved);
    if (keys.length === 0) {
      const dt = document.createElement('dt');
      dt.textContent = 'Sin preset cargado.';
      resolvedList.appendChild(dt);
      return;
    }
    for (const field of ALL_FIELDS) {
      if (!(field.id in resolved)) continue;
      resolvedList.append(buildResolvedRow(field.id, field.labelEs, resolved[field.id]));
    }
    const shown = new Set(ALL_FIELDS.map((field) => field.id));
    for (const key of keys) {
      if (shown.has(key)) continue;
      resolvedList.append(buildResolvedRow(key, key, resolved[key]));
    }
  };

  const refreshPreset = () => {
    if (presets.size === 0) return;
    baseResolved = resolvePreset(activePresetId, presets);
    overrides = loadOverrides(activePresetId);
    resolved = applyOverrides(baseResolved, overrides);
    settingsPanel.setValues(resolved);
    renderProject();
  };

  const persistOverrides = () => {
    saveOverrides(activePresetId, overrides);
    resolved = applyOverrides(baseResolved, overrides);
    settingsPanel.setValues(resolved);
    renderProject();
  };

  const handleFieldChange = (field: PresetField, value: PresetValue) => {
    overrides = { ...overrides, [field.id]: value };
    persistOverrides();
    if (field.affectsAnalysis) scheduleReanalysis();
  };

  const resetCurrentPreset = (message: string) => {
    clearOverrides(activePresetId);
    window.clearTimeout(reanalysisTimer);
    refreshPreset();
    if (currentGroup) runAnalysis(currentGroup);
    showToast(message, 'success');
  };

  const switchPreset = (id: string) => {
    if (!presets.has(id) || id === activePresetId) return;
    activePresetId = id;
    writeStored(ACTIVE_PRESET_KEY, id);
    window.clearTimeout(reanalysisTimer);
    refreshPreset();
    if (currentGroup) runAnalysis(currentGroup);
    showToast(`Preset activo: ${presets.get(id)?.name ?? id}`, 'success');
  };

  const exportPreset = () => {
    const filename = `preset-${activePresetId}.json`;
    const payload = JSON.stringify(
      { id: activePresetId, exportedAt: new Date().toISOString(), ...resolved },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Preset exportado: ${filename}`, 'success');
  };

  const loadPresetFromText = (text: string): boolean => {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const obj = parsed as Record<string, unknown>;
    const rawValues =
      obj.values && typeof obj.values === 'object' && !Array.isArray(obj.values)
        ? (obj.values as Record<string, unknown>)
        : obj;
    const flat = flattenPresetValues(rawValues);
    const known = new Map(ALL_FIELDS.map((field) => [field.id, field]));
    const next: PresetValues = { ...overrides };
    let count = 0;
    let affects = false;
    for (const [key, value] of Object.entries(flat)) {
      const field = known.get(key);
      if (!field) continue;
      next[key] = value;
      count++;
      if (field.affectsAnalysis) affects = true;
    }
    if (count === 0) return false;
    overrides = next;
    persistOverrides();
    if (affects) scheduleReanalysis();
    return true;
  };

  const VALID_TABS: readonly TabId[] = ['prepare', 'preview', 'project'];
  const storedTab = readStored(LAST_TAB_KEY) as TabId | null;
  const initialTab: TabId = storedTab && VALID_TABS.includes(storedTab) ? storedTab : 'prepare';

  const tabs = new Tabs({
    root: app,
    initial: initialTab,
    onChange: (tab: TabId) => {
      writeStored(LAST_TAB_KEY, tab);
      const showWorkspace = hasModel && tab !== 'project';
      workspace.hidden = !showWorkspace;
      workspace.classList.toggle('is-preview', tab === 'preview');
      workspace.setAttribute('aria-labelledby', `tab-${tab}`);
      projectView.hidden = tab !== 'project';
    },
  });

  const settingsPanel = new SettingsPanel({
    container: settingsContainer,
    onChange: handleFieldChange,
    onReset: () => resetCurrentPreset('Preset restablecido'),
  });

  const ensureViewer = (): Viewer => {
    if (!viewer) viewer = new Viewer(viewerHost);
    return viewer;
  };

  const showView = (view: 'gallery' | 'viewer') => {
    const isGallery = view === 'gallery';
    hasModel = !isGallery;
    galleryView.classList.toggle('is-hidden', !isGallery);
    backButton.hidden = isGallery;
    nowApplyTab();
  };

  const nowApplyTab = () => {
    const tab = tabs.current;
    workspace.hidden = !(hasModel && tab !== 'project');
    workspace.classList.toggle('is-preview', tab === 'preview');
    workspace.setAttribute('aria-labelledby', `tab-${tab}`);
    projectView.hidden = tab !== 'project';
  };

  const setLoadingProgress = (ratio: number | null) => {
    if (ratio === null) {
      loadingProgress.hidden = true;
      loadingProgressFill.style.width = '0%';
      loadingProgress.setAttribute('aria-valuenow', '0');
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    loadingProgress.hidden = false;
    loadingProgressFill.style.width = `${pct}%`;
    loadingProgress.setAttribute('aria-valuenow', String(pct));
  };

  const setLoading = (active: boolean) => {
    loadingOverlay.hidden = !active;
    if (!active) setLoadingProgress(null);
  };

  const showLoadError = (error: unknown, returnToGallery = false) => {
    console.error('Error al cargar el modelo:', error);
    const detail = error instanceof Error ? error.message : String(error);
    showToast(`No se pudo cargar el modelo: ${detail}`, 'error');
    if (returnToGallery) showView('gallery');
  };

  const handleLoadedModel = (group: THREE.Group, v: Viewer) => {
    currentGroup = group;
    v.setObject(group);
    if (tabs.current === 'project') tabs.activate('prepare');
    runAnalysis(group);
    showToast('Modelo cargado', 'success');
  };

  const handleLocalFile = async (file: File) => {
    const v = ensureViewer();
    const hadModel = hasModel;
    showView('viewer');
    setLoading(true);
    setAnalysisStatus('idle');
    analysisRun++;
    resetAnalysisUi();
    try {
      const group = await loadFromFile(file);
      handleLoadedModel(group, v);
    } catch (error) {
      // Si no había un modelo previo, volver a la galería; si lo había, reanalizarlo.
      showLoadError(error, !hadModel);
      if (hadModel && currentGroup) runAnalysis(currentGroup);
    } finally {
      setLoading(false);
    }
  };

  const handleInvalid = (file: File) => {
    showToast(`Formato no soportado: ${file.name}. Usa un archivo .3mf`, 'error');
  };

  const openGalleryModel = async (model: ModelEntry) => {
    const v = ensureViewer();
    showView('viewer');
    setLoading(true);
    setLoadingProgress(null);
    setAnalysisStatus('idle');
    analysisRun++;
    resetAnalysisUi();
    try {
      const group = await loadFromUrl(joinUrl(BASE_URL, model.file), (loaded, total) => {
        setLoadingProgress(loaded / total);
      });
      handleLoadedModel(group, v);
      // Solo se recuerdan los modelos abiertos desde la galería, no los locales.
      writeStored(LAST_MODEL_KEY, model.id);
    } catch (error) {
      showLoadError(error, true);
    } finally {
      setLoading(false);
    }
  };

  setupDragDrop({ element: viewerHost, onFile: handleLocalFile, onInvalid: handleInvalid });
  setupDragDrop({ element: galleryView, onFile: handleLocalFile, onInvalid: handleInvalid });

  const gallery = new Gallery({
    container: galleryView,
    baseUrl: BASE_URL,
    onOpen: (model) => {
      void openGalleryModel(model);
    },
  });

  openButton.addEventListener('click', () => {
    openModelPicker({ onFile: handleLocalFile, onInvalid: handleInvalid });
  });

  loadPresetButton.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      file
        .text()
        .then((text) => {
          const ok = loadPresetFromText(text);
          showToast(
            ok ? `Preset cargado desde ${file.name}` : 'El JSON no contiene campos de preset válidos',
            ok ? 'success' : 'error',
          );
        })
        .catch((error) => {
          console.error('Error al cargar preset:', error);
          showToast('No se pudo leer el preset: JSON no válido', 'error');
        });
    });
    document.body.appendChild(input);
    input.click();
  });

  backButton.addEventListener('click', () => {
    analysisRun++;
    window.clearTimeout(reanalysisTimer);
    setAnalysisStatus('idle');
    showView('gallery');
  });

  heatmapToggle.addEventListener('change', () => setHeatmapVisible(heatmapToggle.checked));

  panelToggle.addEventListener('click', () => {
    const open = panelBody.hidden;
    panelBody.hidden = !open;
    panelToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    panelEl.classList.toggle('is-collapsed', !open);
  });

  projectNameInput.value = readStored(PROJECT_NAME_KEY) ?? '';
  projectNameInput.addEventListener('input', () => {
    writeStored(PROJECT_NAME_KEY, projectNameInput.value);
  });

  presetSelect.addEventListener('change', () => switchPreset(presetSelect.value));
  exportPresetButton.addEventListener('click', exportPreset);
  resetOverridesButton.addEventListener('click', () => resetCurrentPreset('Overrides reseteados'));

  window.addEventListener('beforeunload', () => {
    // Invalida cualquier análisis en curso para no mostrar un toast al cerrar.
    analysisRun++;
    window.clearTimeout(reanalysisTimer);
    analysis.dispose();
    viewer?.dispose();
  });

  showView('gallery');
  const presetsReady = loadPresets(BASE_URL)
    .then((loaded) => {
      presets = loaded;
      refreshPreset();
    })
    .catch((error) => {
      console.error('No se pudieron cargar los presets:', error);
      settingsPanel.showUnavailable('No se pudieron cargar los presets.');
      showToast('No se pudieron cargar los presets', 'error');
    });

  void gallery.load().then((models) => {
    const lastModelId = readStored(LAST_MODEL_KEY);
    if (!lastModelId) return;
    const lastModel = models.find((model) => model.id === lastModelId);
    if (!lastModel) return;
    void presetsReady.then(() => openGalleryModel(lastModel));
  });
}

function buildResolvedRow(key: string, label: string, value: PresetValue): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  const keySpan = document.createElement('span');
  keySpan.className = 'resolved-key';
  keySpan.textContent = `(${key})`;
  const valueSpan = document.createElement('span');
  valueSpan.className = 'resolved-value';
  valueSpan.textContent = typeof value === 'boolean' ? (value ? 'sí' : 'no') : String(value);
  dd.append(keySpan, valueSpan);
  fragment.append(dt, dd);
  return fragment;
}

init();
