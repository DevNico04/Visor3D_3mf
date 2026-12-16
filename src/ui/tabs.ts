export type TabId = 'prepare' | 'preview' | 'project';

export interface TabsOptions {
  root: HTMLElement;
  initial?: TabId;
  onChange?: (tab: TabId) => void;
}

/** Gestiona las tabs Prepare / Preview / Project (Device y Calibration quedan deshabilitadas). */
export class Tabs {
  private readonly root: HTMLElement;
  private readonly onChange?: (tab: TabId) => void;
  private currentTab: TabId;

  constructor({ root, initial = 'prepare', onChange }: TabsOptions) {
    this.root = root;
    this.onChange = onChange;
    this.currentTab = initial;
    const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('.tab:not(:disabled)'));
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab as TabId | undefined;
        if (id) this.activate(id);
      });
      tab.addEventListener('keydown', (event) => {
        let nextIndex: number | null = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        const next = tabs[nextIndex];
        const id = next.dataset.tab as TabId | undefined;
        if (!id) return;
        this.activate(id);
        next.focus();
      });
    });
    this.sync();
    this.onChange?.(this.currentTab);
  }

  get current(): TabId {
    return this.currentTab;
  }

  activate(id: TabId): void {
    if (id === this.currentTab) return;
    this.currentTab = id;
    this.sync();
    this.onChange?.(id);
  }

  private sync(): void {
    for (const tab of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.tab'))) {
      const active = tab.dataset.tab === this.currentTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      // Roving tabindex: solo la tab activa entra en el orden de tabulación.
      tab.tabIndex = active ? 0 : -1;
    }
  }
}
