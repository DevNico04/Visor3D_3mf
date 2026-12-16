import { formatBytes, formatRelativeDate } from '../utils/format';
import { joinUrl } from '../utils/url';

export interface ModelEntry {
  id: string;
  name: string;
  file: string;
  thumb: string | null;
  sizeBytes: number;
  sha256: string;
  addedAt: string;
}

interface ModelsJson {
  generatedAt: string;
  models: ModelEntry[];
}

export interface GalleryOptions {
  container: HTMLElement;
  baseUrl: string;
  onOpen: (model: ModelEntry) => void;
}

const CUBE_SVG =
  '<svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M12 2.5 3.5 7.2v9.6L12 21.5l8.5-4.7V7.2z"/><path d="M3.5 7.2 12 12l8.5-4.8M12 12v9.5"/></svg>';

const SKELETON_COUNT = 8;

export class Gallery {
  private readonly container: HTMLElement;
  private readonly baseUrl: string;
  private readonly onOpen: (model: ModelEntry) => void;

  constructor({ container, baseUrl, onOpen }: GalleryOptions) {
    this.container = container;
    this.baseUrl = baseUrl;
    this.onOpen = onOpen;
  }

  /** Carga models.json y devuelve la lista de modelos (vacía si falla o no hay). */
  async load(): Promise<ModelEntry[]> {
    this.container.classList.remove('gallery-view--empty');
    this.renderSkeletons();
    this.container.setAttribute('aria-busy', 'true');

    let data: ModelsJson | null = null;
    try {
      const response = await fetch(joinUrl(this.baseUrl, 'models.json'), { cache: 'no-store' });
      if (response.ok) {
        const json: unknown = await response.json();
        if (json && typeof json === 'object' && Array.isArray((json as ModelsJson).models)) {
          data = json as ModelsJson;
        }
      }
    } catch (error) {
      console.warn('No se pudo cargar models.json:', error);
    } finally {
      this.container.removeAttribute('aria-busy');
    }

    if (!data) {
      this.renderError(
        'No se encontró la galería de modelos (models.json). Comprueba tu conexión o vuelve a intentarlo.',
      );
      return [];
    }
    if (data.models.length === 0) {
      this.renderEmpty();
      return [];
    }
    this.renderModels(data.models);
    return data.models;
  }

  private renderSkeletons(): void {
    this.container.replaceChildren();
    const grid = document.createElement('div');
    grid.className = 'gallery-grid';
    grid.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < SKELETON_COUNT; i++) {
      const card = document.createElement('div');
      card.className = 'skeleton-card';
      const media = document.createElement('div');
      media.className = 'skeleton skeleton-card__media';
      const body = document.createElement('div');
      body.className = 'skeleton-card__body';
      const lineA = document.createElement('span');
      lineA.className = 'skeleton skeleton-card__line';
      const lineB = document.createElement('span');
      lineB.className = 'skeleton skeleton-card__line skeleton-card__line--short';
      body.append(lineA, lineB);
      card.append(media, body);
      grid.appendChild(card);
    }
    const status = document.createElement('p');
    status.className = 'sr-only';
    status.textContent = 'Cargando galería…';
    this.container.append(grid, status);
  }

  private renderError(message: string): void {
    this.container.replaceChildren();
    this.container.classList.add('gallery-view--empty');
    const box = document.createElement('div');
    box.className = 'gallery-empty';
    const text = document.createElement('p');
    text.textContent = message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn--primary gallery-retry';
    retry.textContent = 'Reintentar';
    retry.addEventListener('click', () => {
      void this.load();
    });
    box.append(text, retry);
    this.container.appendChild(box);
  }

  private renderEmpty(): void {
    this.container.replaceChildren();
    this.container.classList.add('gallery-view--empty');
    const box = document.createElement('div');
    box.className = 'gallery-empty';
    const text = document.createElement('p');
    text.textContent = 'Aún no hay modelos en el portfolio. Arrastra uno para probarlo.';
    box.appendChild(text);
    this.container.appendChild(box);
  }

  private renderModels(models: ModelEntry[]): void {
    this.container.replaceChildren();
    const grid = document.createElement('div');
    grid.className = 'gallery-grid';

    for (const model of models) {
      grid.appendChild(this.createCard(model));
    }
    this.container.appendChild(grid);
  }

  private createCard(model: ModelEntry): HTMLElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'model-card';
    card.dataset.modelId = model.id;

    const media = document.createElement('div');
    media.className = 'model-card__media';

    if (model.thumb) {
      const img = document.createElement('img');
      img.src = joinUrl(this.baseUrl, model.thumb);
      img.alt = `Vista previa de ${model.name}`;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        media.replaceChildren(buildPlaceholder());
      });
      media.appendChild(img);
    } else {
      media.appendChild(buildPlaceholder());
    }

    const body = document.createElement('div');
    body.className = 'model-card__body';

    const title = document.createElement('span');
    title.className = 'model-card__name';
    title.textContent = model.name;
    title.title = model.name;

    const meta = document.createElement('span');
    meta.className = 'model-card__meta';
    const date = formatRelativeDate(model.addedAt);
    meta.textContent = date ? `${formatBytes(model.sizeBytes)} · ${date}` : formatBytes(model.sizeBytes);

    body.append(title, meta);
    card.append(media, body);

    card.addEventListener('click', () => this.onOpen(model));
    return card;
  }
}

function buildPlaceholder(): HTMLElement {
  const placeholder = document.createElement('div');
  placeholder.className = 'model-card__placeholder';
  placeholder.innerHTML = CUBE_SVG;
  return placeholder;
}
