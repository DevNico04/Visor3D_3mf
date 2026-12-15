import './app.css';
import type * as THREE from 'three';
import { Viewer } from './viewer/viewer';
import { loadFromFile, loadFromUrl } from './viewer/loaders';
import { openModelPicker, setupDragDrop } from './ui/drag-drop';
import { Gallery, type ModelEntry } from './ui/gallery';
import { showToast } from './ui/toast';
import { joinUrl } from './utils/url';
import { AnalysisClient, mergeObjectGeometry } from './analysis/client';
import { DEFAULT_THRESHOLDS, type AnalysisResult } from './analysis/types';

const APP_VERSION = '0.3.0';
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

  let viewer: Viewer | null = null;
  const analysis = new AnalysisClient();
  let analysisRun = 0;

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

  const runAnalysis = (group: THREE.Group) => {
    const run = ++analysisRun;
    const geometry = mergeObjectGeometry(group);
    setAnalysisStatus('analyzing');
    analysis
      .analyze(geometry, DEFAULT_THRESHOLDS)
      .then((result) => {
        geometry.dispose();
        if (run !== analysisRun) return;
        setAnalysisStatus(result);
        console.log('[análisis] acierto', {
          successPct: Number(result.successPct.toFixed(2)),
          breakdown: result.breakdown,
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

  window.addEventListener('beforeunload', () => {
    analysis.dispose();
    viewer?.dispose();
  });

  showView('gallery');
  void gallery.load();
}

init();
