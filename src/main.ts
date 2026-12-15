import './app.css';
import { Viewer } from './viewer/viewer';
import { loadFromFile } from './viewer/loaders';
import { openModelPicker, setupDragDrop } from './ui/drag-drop';
import { showToast } from './ui/toast';

const APP_VERSION = '0.1.0';
const REPO_URL = 'https://github.com/DevNico04/Visor3D_3mf';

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
      <span class="app-header__spacer"></span>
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
      <div class="viewer-host" id="viewer-host">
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
  const viewerHost = root.querySelector<HTMLElement>('#viewer-host');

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
    // En Fase 1 el canvas está siempre visible; las vistas llegan en fases posteriores.
    if (viewerHost) viewerHost.classList.remove('is-hidden');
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

  const viewerHost = app.querySelector<HTMLElement>('#viewer-host')!;
  const loadingOverlay = app.querySelector<HTMLElement>('#loading-overlay')!;
  const openButton = app.querySelector<HTMLButtonElement>('#open-local')!;

  const viewer = new Viewer(viewerHost);

  const handleFile = async (file: File) => {
    loadingOverlay.hidden = false;
    try {
      const group = await loadFromFile(file);
      viewer.setObject(group);
      showToast('Modelo cargado', 'success');
    } catch (error) {
      console.error('Error al cargar el modelo:', error);
      const detail = error instanceof Error ? error.message : String(error);
      showToast(`No se pudo cargar el modelo: ${detail}`, 'error');
    } finally {
      loadingOverlay.hidden = true;
    }
  };

  const handleInvalid = (file: File) => {
    showToast(`Formato no soportado: ${file.name}. Usa un archivo .3mf`, 'error');
  };

  setupDragDrop({ element: viewerHost, onFile: handleFile, onInvalid: handleInvalid });

  openButton.addEventListener('click', () => {
    openModelPicker({ onFile: handleFile, onInvalid: handleInvalid });
  });

  window.addEventListener('beforeunload', () => viewer.dispose());
}

init();
