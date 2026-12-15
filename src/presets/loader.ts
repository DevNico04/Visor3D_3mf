import { joinUrl } from '../utils/url';
import { DEFAULT_THRESHOLDS, type Thresholds } from '../analysis/types';
import {
  PRESET_IDS,
  type Preset,
  type PresetValue,
  type PresetValues,
  type ResolvedPreset,
} from './schema';

const OVERRIDES_PREFIX = 'visor3d:overrides:';

/** Carga los presets conocidos desde `presets/<id>.json` bajo baseUrl. */
export async function loadPresets(baseUrl: string): Promise<Map<string, Preset>> {
  const entries = await Promise.all(
    PRESET_IDS.map(async (id) => {
      const response = await fetch(joinUrl(baseUrl, `presets/${id}.json`));
      if (!response.ok) throw new Error(`No se pudo cargar el preset ${id} (${response.status})`);
      const json = (await response.json()) as Preset;
      return [json.id || id, json] as const;
    }),
  );
  return new Map(entries);
}

/** Aplana values anidados: { analysis: { safeAngleDeg: 45 } } → { "analysis.safeAngleDeg": 45 }. */
export function flattenPresetValues(
  values: Record<string, unknown>,
  prefix = '',
): ResolvedPreset {
  const result: ResolvedPreset = {};
  for (const [key, value] of Object.entries(values)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenPresetValues(value as Record<string, unknown>, fullKey));
    } else if (
      typeof value === 'number' ||
      typeof value === 'string' ||
      typeof value === 'boolean'
    ) {
      result[fullKey] = value;
    }
  }
  return result;
}

/** Resuelve la herencia (hijo sobrescribe a padre) y devuelve un objeto plano. */
export function resolvePreset(id: string, presets: Map<string, Preset>): ResolvedPreset {
  const chain: Preset[] = [];
  const seen = new Set<string>();
  let currentId: string | null = id;
  while (currentId) {
    if (seen.has(currentId)) {
      throw new Error(`Herencia circular en el preset ${currentId}`);
    }
    seen.add(currentId);
    const preset = presets.get(currentId);
    if (!preset) throw new Error(`Preset desconocido: ${currentId}`);
    chain.push(preset);
    currentId = preset.inherits;
  }
  const resolved: ResolvedPreset = {};
  // De raíz a hijo: los hijos sobrescriben a los padres.
  for (const preset of chain.reverse()) {
    Object.assign(resolved, flattenPresetValues(preset.values));
  }
  return resolved;
}

export function applyOverrides(resolved: ResolvedPreset, overrides: PresetValues): ResolvedPreset {
  return { ...resolved, ...overrides };
}

export function overridesStorageKey(presetId: string): string {
  return `${OVERRIDES_PREFIX}${presetId}`;
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadOverrides(presetId: string): PresetValues {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(overridesStorageKey(presetId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: PresetValues = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveOverrides(presetId: string, overrides: PresetValues): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(overridesStorageKey(presetId), JSON.stringify(overrides));
  } catch (error) {
    console.warn('No se pudieron guardar los overrides:', error);
  }
}

export function clearOverrides(presetId: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(overridesStorageKey(presetId));
  } catch {
    // sin almacenamiento: nada que borrar
  }
}

/** Umbrales de análisis leídos del preset resuelto. */
export function presetThresholds(resolved: ResolvedPreset): Thresholds {
  const safe = resolved['analysis.safeAngleDeg'];
  const warn = resolved['analysis.warnAngleDeg'];
  return {
    safeAngleDeg: typeof safe === 'number' ? safe : DEFAULT_THRESHOLDS.safeAngleDeg,
    warnAngleDeg: typeof warn === 'number' ? warn : DEFAULT_THRESHOLDS.warnAngleDeg,
  };
}

export type { PresetValue };
