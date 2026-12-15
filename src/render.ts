import { Viewer } from './viewer/viewer';
import { loadFromUrl } from './viewer/loaders';
import { joinUrl } from './utils/url';

declare global {
  interface Window {
    __modelReady?: boolean;
    __modelError?: string;
  }
}

function waitFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/**
 * Página "headless render": carga /render.html?model=<archivo>.3mf, encuadra el
 * modelo y marca window.__modelReady para que Playwright tome la captura.
 */
async function main(): Promise<void> {
  const host = document.querySelector<HTMLElement>('#render-host');
  if (!host) return;
  const model = new URLSearchParams(location.search).get('model');
  if (!model) {
    window.__modelError = 'Falta el parámetro ?model=';
    return;
  }
  try {
    const viewer = new Viewer(host);
    const group = await loadFromUrl(joinUrl(import.meta.env.BASE_URL, `models/${model}`));
    viewer.setObject(group);
    // Un par de frames extra para que el primer render esté pintado.
    await waitFrames(3);
    window.__modelReady = true;
  } catch (error) {
    window.__modelError = error instanceof Error ? error.message : String(error);
  }
}

void main();
