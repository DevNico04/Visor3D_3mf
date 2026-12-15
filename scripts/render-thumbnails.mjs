#!/usr/bin/env node
// Genera public/models/thumbs/<id>.png para cada .3mf con Playwright + Chromium.
// Usa la página /render.html del build (dist/), que marca window.__modelReady.
// Si un modelo falla (timeout 30 s o error), escribe un placeholder PNG.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modelsDir = path.join(root, 'public', 'models');
const thumbsDir = path.join(modelsDir, 'thumbs');
const distDir = path.join(root, 'dist');
const RENDER_TIMEOUT_MS = 30_000;
const RENDER_BASE = '/Visor3D_3mf/';
const VIEWPORT = 512;

function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

if (!existsSync(distDir)) {
  console.error('No existe dist/. Ejecuta antes: npm run build');
  process.exit(1);
}
if (!existsSync(modelsDir)) {
  mkdirSync(modelsDir, { recursive: true });
}
mkdirSync(thumbsDir, { recursive: true });

// Argumentos opcionales: nombres de archivo o ids para renderizar solo esos.
const filters = new Set(process.argv.slice(2));

const files = readdirSync(modelsDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.3mf'))
  .map((entry) => entry.name);

const usedIds = new Set();
const jobs = files.map((name) => {
  const base = name.slice(0, -4);
  const slug = slugify(base) || 'modelo';
  let id = slug;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${slug}-${suffix++}`;
  }
  usedIds.add(id);
  return { name, id };
});

const selected =
  filters.size > 0
    ? jobs.filter((job) => filters.has(job.name) || filters.has(job.id))
    : jobs;

if (selected.length === 0) {
  console.log('render-thumbnails: no hay modelos .3mf que renderizar');
  process.exit(0);
}

const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

// El binario "headless shell" no siempre tiene WebGL; el Chromium completo en
// modo headless nuevo sí (con SwiftShader). RENDER_CHROMIUM_PATH permite usar
// un Chrome/Chromium concreto en local.
async function launchChromium() {
  const executablePath = process.env.RENDER_CHROMIUM_PATH;
  if (executablePath) {
    return chromium.launch({ executablePath, args: GL_ARGS });
  }
  try {
    return await chromium.launch({ channel: 'chromium', args: GL_ARGS });
  } catch (error) {
    const detail = error instanceof Error ? error.message.split('\n')[0] : String(error);
    console.warn(`render-thumbnails: Chromium completo no arrancó (${detail}); uso el headless por defecto`);
    return chromium.launch({ args: GL_ARGS });
  }
}

let server;
let browser;
let okCount = 0;
let fallbackCount = 0;

try {
  server = await preview({
    root,
    base: RENDER_BASE,
    preview: { host: '127.0.0.1', port: 4173, strictPort: false },
    logLevel: 'warn',
  });
  const baseUrl = server.resolvedUrls?.local?.[0] ?? `http://127.0.0.1:4173${RENDER_BASE}`;

  browser = await launchChromium();
  const context = await browser.newContext({
    viewport: { width: VIEWPORT, height: VIEWPORT },
    deviceScaleFactor: 1,
  });

  let placeholderPng = null;
  const getPlaceholder = async () => {
    if (placeholderPng) return placeholderPng;
    const page = await context.newPage();
    try {
      const dataUrl = await page.evaluate((size) => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D no disponible');
        const bg = ctx.createLinearGradient(0, 0, size, size);
        bg.addColorStop(0, '#241b35');
        bg.addColorStop(1, '#2f2442');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, size, size);
        const glow = ctx.createRadialGradient(size * 0.3, size * 0.25, 0, size * 0.3, size * 0.25, size * 0.6);
        glow.addColorStop(0, 'rgba(192, 132, 252, 0.28)');
        glow.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, size, size);

        // Icono de cubo isométrico
        const cx = size / 2;
        const cy = size * 0.42;
        const s = size * 0.2;
        const dx = s * 0.87;
        const top = [cx, cy - s];
        const ur = [cx + dx, cy - s * 0.5];
        const lr = [cx + dx, cy + s * 0.5];
        const bottom = [cx, cy + s];
        const ll = [cx - dx, cy + s * 0.5];
        const ul = [cx - dx, cy - s * 0.5];
        const mid = [cx, cy];
        ctx.strokeStyle = '#c9bfe0';
        ctx.lineWidth = size * 0.012;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(top[0], top[1]);
        for (const p of [ur, lr, bottom, ll, ul]) ctx.lineTo(p[0], p[1]);
        ctx.closePath();
        ctx.moveTo(mid[0], mid[1]);
        ctx.lineTo(ul[0], ul[1]);
        ctx.moveTo(mid[0], mid[1]);
        ctx.lineTo(ur[0], ur[1]);
        ctx.moveTo(mid[0], mid[1]);
        ctx.lineTo(bottom[0], bottom[1]);
        ctx.stroke();

        ctx.fillStyle = '#c9bfe0';
        ctx.font = `600 ${Math.round(size * 0.066)}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Sin vista previa', cx, size * 0.86);
        return canvas.toDataURL('image/png');
      }, VIEWPORT);
      placeholderPng = Buffer.from(dataUrl.split(',')[1], 'base64');
      return placeholderPng;
    } finally {
      await page.close().catch(() => {});
    }
  };

  for (const job of selected) {
    const outPath = path.join(thumbsDir, `${job.id}.png`);
    const page = await context.newPage();
    const started = Date.now();
    try {
      const url = `${baseUrl}render.html?model=${encodeURIComponent(job.name)}`;
      await page.goto(url, { waitUntil: 'load', timeout: RENDER_TIMEOUT_MS });
      await page.waitForFunction(
        () => window.__modelReady === true || typeof window.__modelError === 'string',
        undefined,
        { timeout: RENDER_TIMEOUT_MS },
      );
      const modelError = await page.evaluate(() => window.__modelError ?? null);
      if (modelError) throw new Error(modelError);
      await page.screenshot({ path: outPath, type: 'png' });
      okCount++;
      console.log(`[thumb] ${job.name} -> ${path.basename(outPath)} ok (${Date.now() - started} ms)`);
    } catch (error) {
      fallbackCount++;
      const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
      try {
        writeFileSync(outPath, await getPlaceholder());
        console.log(`[thumb] ${job.name} -> ${path.basename(outPath)} fallback: ${reason}`);
      } catch (placeholderError) {
        const detail = placeholderError instanceof Error ? placeholderError.message : String(placeholderError);
        console.error(`[thumb] ${job.name} -> error al escribir placeholder: ${detail}`);
      }
    } finally {
      await page.close().catch(() => {});
    }
  }
} catch (error) {
  console.error('render-thumbnails: error fatal:', error);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  await server?.close().catch(() => {});
}

if (selected.length > 0) {
  console.log(`render-thumbnails: ${okCount} ok, ${fallbackCount} fallback de ${selected.length} modelos`);
}
