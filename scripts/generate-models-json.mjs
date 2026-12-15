#!/usr/bin/env node
// Escanea public/models/*.3mf y escribe public/models.json (esquema de features.md §5.1)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modelsDir = path.join(root, 'public', 'models');
const thumbsDir = path.join(modelsDir, 'thumbs');
const outFile = path.join(root, 'public', 'models.json');

function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

if (!existsSync(modelsDir)) {
  mkdirSync(modelsDir, { recursive: true });
}

const files = readdirSync(modelsDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.3mf'))
  .map((entry) => entry.name);

const usedIds = new Set();
const models = files.map((name) => {
  const base = name.slice(0, -4);
  let id = slugify(base) || 'modelo';
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${slugify(base)}-${suffix++}`;
  }
  usedIds.add(id);

  const fullPath = path.join(modelsDir, name);
  const stats = statSync(fullPath);
  const buffer = readFileSync(fullPath);
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const thumbFile = path.join(thumbsDir, `${id}.png`);

  return {
    id,
    name,
    file: `models/${name}`,
    thumb: existsSync(thumbFile) ? `models/thumbs/${id}.png` : null,
    sizeBytes: stats.size,
    sha256,
    addedAt: stats.mtime.toISOString(),
  };
});

// Más reciente primero
models.sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));

const data = {
  generatedAt: new Date().toISOString(),
  models,
};

writeFileSync(outFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
console.log(`models.json: ${models.length} modelos (${models.filter((m) => m.thumb).length} con thumbnail)`);
