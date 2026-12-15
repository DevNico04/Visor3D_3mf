import './app.css';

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
      ${TABS.map(
        (tab, i) => `
        <section
          class="tab-panel${i === 0 ? ' is-active' : ''}"
          id="panel-${tab.id}"
          role="tabpanel"
          aria-labelledby="tab-${tab.id}"
          data-panel="${tab.id}"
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
      panel.classList.toggle('is-active', panel.dataset.panel === id);
    }
  };

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      if (tab.dataset.tab) activate(tab.dataset.tab);
    });
  }
}

const app = document.querySelector<HTMLElement>('#app');
if (app) {
  app.innerHTML = buildLayout();
  setupTabs(app);
}
