import './app.css';
import * as THREE from 'three';
import { Viewer } from './viewer/viewer';
import { loadFromFile, loadFromUrl } from './viewer/loaders';
import { applyHeatmap, removeHeatmap, HEATMAP_PALETTE } from './viewer/heatmap';
import { openModelPicker, setupDragDrop } from './ui/drag-drop';
import { Gallery, type ModelEntry } from './ui/gallery';
import { showToast } from './ui/toast';
import { joinUrl } from './utils/url';
import {
  AnalysisClient,
  mergeObjectGeometryWithParts,
  type MergedGeometryPart,
} from './analysis/client';
import { DEFAULT_THRESHOLDS, type AnalysisResult } from './analysis/types';

const APP_VERSION = '0.4.0';
const REPO_URL = 'https://github.com/DevNico04/Visor3D_3mf';
const BASE_URL = import.meta.env.BASE_URL;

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
      <button class="btn btn--primary" id="open-local" type="button">Abrir modelo local</button>
    </header>

    <nav class="app-tabs" role="tablist" aria-label="Vistas de la aplicación">
      ${TABS.map(
        (tab, i) => `
        <button
          class="tab${i === 0 ? ' is-active' : ''}"
          role="tab"
          id="tab-${tab.id}"
          aria-controls="panel-${tab.id}"
          aria-selected="${i === 0 ? 'true' : 'false'}"
          ${tab.disabled ? 'disabled title="No disponible en modo web" aria-disabled="true"' : ''}
          data-tab="${tab.id}"
        >${tab.label}</button>`,
      ).join('')}
    </nav>

    <main class="app-main">
      <section class="gallery-view" id="gallery-view" aria-label="Galería de modelos"></section>
      <div class="viewer-host is-hidden" id="viewer-host">
        <div class="drop-overlay" aria-hidden="true">Suelta el archivo .3mf aquí</div>
        <div class="loading-overlay" id="loading-overlay" hidden>
          <span class="spinner" aria-hidden="true"></span>
          <span>Cargando modelo…</span>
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
      ${TABS.map(
        (tab, i) => `
        <section
          class="tab-panel${i === 0 ? ' is-active' : ''}"
          id="panel-${tab.id}"
          role="tabpanel"
          aria-labelledby="tab-${tab.id}"
          data-panel="${tab.id}"
          hidden
        ></section>`,
      ).join('')}
    </main>

    <footer class="app-footer">
      <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">Repositorio en GitHub</a>
      <span>v${APP_VERSION}</span>
    </footer>
  `;
}

function setupTabs(root: HTMLElement): void {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('.tab:not(:disabled)'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('.tab-panel'));

  const activate = (id: string) => {
    for (const tab of tabs) {
      const active = tab.dataset.tab === id;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const panel of panels) {
      const active = panel.dataset.panel === id;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    }
  };

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      if (tab.dataset.tab) activate(tab.dataset.tab);
    });
  }
}

function init(): void {
  const app = document.querySelector<HTMLElement>('#app');
  if (!app) return;

  app.innerHTML = buildLayout();
  setupTabs(app);

  const galleryView = app.querySelector<HTMLElement>('#gallery-view')!;
  const viewerHost = app.querySelector<HTMLElement>('#viewer-host')!;
  const loadingOverlay = app.querySelector<HTMLElement>('#loading-overlay')!;
  const openButton = app.querySelector<HTMLButtonElement>('#open-local')!;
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

  let viewer: Viewer | null = null;
  const analysis = new AnalysisClient();
  let analysisRun = 0;
  let mergedParts: MergedGeometryPart[] = [];
  let lastResult: AnalysisResult | null = null;
  let heatmapEnabled = true;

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

    zonesEl.innerHTML =
      result.zones.length === 0
        ? '<p class="zones-empty">Sin islas detectadas.</p>'
        : `<p class="zones-title">Zonas críticas (islas)</p>` +
          result.zones
            .map(
              (zone) => `
            <button class="zone-item" type="button" data-zone="${zone.id}">
              <span class="zone-item__id">Zona ${zone.id + 1}</span>
              <span class="zone-item__meta">${zone.area.toFixed(1)} mm² · ${zone.faceCount} caras</span>
              <span class="zone-item__meta">centro (${zone.centroid.map((c) => c.toFixed(1)).join(', ')})</span>
            </button>`,
            )
            .join('');

    for (const button of Array.from(zonesEl.querySelectorAll<HTMLButtonElement>('.zone-item'))) {
      button.addEventListener('click', () => {
        const zone = result.zones[Number(button.dataset.zone)];
        if (!zone || !viewer) return;
        viewer.focusOn(new THREE.Vector3(zone.centroid[0], zone.centroid[1], zone.centroid[2]));
        viewer.pulseCurrent();
      });
    }
  };

  const runAnalysis = (group: THREE.Group) => {
    const run = ++analysisRun;
    const merged = mergeObjectGeometryWithParts(group);
    const geometry = merged.geometry;
    mergedParts = merged.parts;
    lastResult = null;
    setAnalysisStatus('analyzing');
    analysis
      .analyze(geometry, DEFAULT_THRESHOLDS)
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

  const ensureViewer = (): Viewer => {
    if (!viewer) viewer = new Viewer(viewerHost);
    return viewer;
  };

  const showView = (view: 'gallery' | 'viewer') => {
    const isGallery = view === 'gallery';
    galleryView.classList.toggle('is-hidden', !isGallery);
    viewerHost.classList.toggle('is-hidden', isGallery);
    backButton.hidden = isGallery;
  };

  const setLoading = (active: boolean) => {
    loadingOverlay.hidden = !active;
  };

  const showLoadError = (error: unknown, returnToGallery = false) => {
    console.error('Error al cargar el modelo:', error);
    const detail = error instanceof Error ? error.message : String(error);
    showToast(`No se pudo cargar el modelo: ${detail}`, 'error');
    if (returnToGallery) showView('gallery');
  };

  const handleLocalFile = async (file: File) => {
    const v = ensureViewer();
    showView('viewer');
    setLoading(true);
    setAnalysisStatus('idle');
    analysisRun++;
    resetAnalysisUi();
    try {
      const group = await loadFromFile(file);
      v.setObject(group);
      runAnalysis(group);
      showToast('Modelo cargado', 'success');
    } catch (error) {
      showLoadError(error);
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
    setAnalysisStatus('idle');
    analysisRun++;
    resetAnalysisUi();
    try {
      const group = await loadFromUrl(joinUrl(BASE_URL, model.file));
      v.setObject(group);
      runAnalysis(group);
      showToast('Modelo cargado', 'success');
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

  backButton.addEventListener('click', () => {
    analysisRun++;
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

  window.addEventListener('beforeunload', () => {
    analysis.dispose();
    viewer?.dispose();
  });

  showView('gallery');
  void gallery.load();
}

init();
