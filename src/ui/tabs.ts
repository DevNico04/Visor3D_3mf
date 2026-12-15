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
    for (const tab of Array.from(root.querySelectorAll<HTMLButtonElement>('.tab:not(:disabled)'))) {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab as TabId | undefined;
        if (id) this.activate(id);
      });
    }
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
    }
  }
}
