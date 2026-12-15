import { describe, expect, it, beforeEach } from 'vitest';
import {
  applyOverrides,
  clearOverrides,
  flattenPresetValues,
  loadOverrides,
  presetThresholds,
  resolvePreset,
  saveOverrides,
} from './loader';
import type { Preset } from './schema';

const base: Preset = {
  id: 'base',
  name: 'Base',
  inherits: null,
  values: {
    layer_height: 0.2,
    wall_loops: 2,
    analysis: { safeAngleDeg: 45, warnAngleDeg: 50 },
  },
};

const a1mini: Preset = {
  id: 'a1mini',
  name: 'A1 Mini',
  inherits: 'base',
  values: { nozzle_diameter: 0.4 },
};

const pla: Preset = {
  id: 'pla_basic',
  name: 'PLA básico',
  inherits: 'a1mini',
  values: { filament_type: 'PLA', nozzle_temperature: 210 },
};

const presets = new Map<string, Preset>([
  ['base', base],
  ['a1mini', a1mini],
  ['pla_basic', pla],
]);

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

describe('presets loader', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
  });

  it('flattens nested values with dotted keys', () => {
    expect(flattenPresetValues(base.values)).toEqual({
      layer_height: 0.2,
      wall_loops: 2,
      'analysis.safeAngleDeg': 45,
      'analysis.warnAngleDeg': 50,
    });
  });

  it('resolves inheritance from root to child', () => {
    const resolved = resolvePreset('pla_basic', presets);
    expect(resolved.layer_height).toBe(0.2);
    expect(resolved.nozzle_diameter).toBe(0.4);
    expect(resolved.filament_type).toBe('PLA');
    expect(resolved['analysis.warnAngleDeg']).toBe(50);
    expect(Object.keys(resolved)).not.toContain('analysis');
  });

  it('child values override parent values', () => {
    const other = new Map(presets);
    other.set('override', {
      id: 'override',
      name: 'Override',
      inherits: 'pla_basic',
      values: { nozzle_temperature: 250, analysis: { warnAngleDeg: 40 } },
    });
    const resolved = resolvePreset('override', other);
    expect(resolved.nozzle_temperature).toBe(250);
    expect(resolved['analysis.warnAngleDeg']).toBe(40);
    expect(resolved['analysis.safeAngleDeg']).toBe(45);
  });

  it('rejects unknown presets and inheritance cycles', () => {
    expect(() => resolvePreset('nope', presets)).toThrow(/desconocido/);
    const cyclic = new Map<string, Preset>([
      ['a', { id: 'a', name: 'A', inherits: 'b', values: {} }],
      ['b', { id: 'b', name: 'B', inherits: 'a', values: {} }],
    ]);
    expect(() => resolvePreset('a', cyclic)).toThrow(/circular/);
  });

  it('applies overrides on top of the resolved preset', () => {
    const resolved = resolvePreset('pla_basic', presets);
    const merged = applyOverrides(resolved, { 'analysis.warnAngleDeg': 40 });
    expect(merged['analysis.warnAngleDeg']).toBe(40);
    expect(merged['analysis.safeAngleDeg']).toBe(45);
    expect(resolved['analysis.warnAngleDeg']).toBe(50);
  });

  it('saves, loads and clears overrides per preset in localStorage', () => {
    saveOverrides('pla_basic', { 'analysis.warnAngleDeg': 40, layer_height: 0.16 });
    expect(loadOverrides('pla_basic')).toEqual({
      'analysis.warnAngleDeg': 40,
      layer_height: 0.16,
    });
    expect(loadOverrides('petg_basic')).toEqual({});
    clearOverrides('pla_basic');
    expect(loadOverrides('pla_basic')).toEqual({});
  });

  it('reads analysis thresholds from the resolved preset', () => {
    const resolved = applyOverrides(resolvePreset('pla_basic', presets), {
      'analysis.warnAngleDeg': 40,
    });
    expect(presetThresholds(resolved)).toEqual({ safeAngleDeg: 45, warnAngleDeg: 40 });
  });
});
