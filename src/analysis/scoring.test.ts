import { describe, expect, it } from 'vitest';
import { computeSuccess } from './scoring';

describe('computeSuccess', () => {
  it('todo seguro da 100 %', () => {
    const result = computeSuccess(new Float32Array([10, 20]), new Uint8Array([0, 0]));
    expect(result.successPct).toBeCloseTo(100, 6);
    expect(result.breakdown).toEqual({ safePct: 100, warnPct: 0, criticalPct: 0, islandPct: 0 });
  });

  it('todo crítico da 30 %', () => {
    const result = computeSuccess(new Float32Array([10, 20]), new Uint8Array([2, 2]));
    expect(result.successPct).toBeCloseTo(30, 6);
    expect(result.breakdown.criticalPct).toBeCloseTo(100, 6);
  });

  it('aplica los pesos 1.0 / 0.7 / 0.3 / 0.0 por área', () => {
    const areas = new Float32Array([1, 1, 1, 1]);
    const severity = new Uint8Array([0, 1, 2, 3]);
    const result = computeSuccess(areas, severity);
    // (1 + 0.7 + 0.3 + 0) / 4 = 0.5 → 50 %
    expect(result.successPct).toBeCloseTo(50, 6);
    expect(result.breakdown.safePct).toBeCloseTo(25, 6);
    expect(result.breakdown.warnPct).toBeCloseTo(25, 6);
    expect(result.breakdown.criticalPct).toBeCloseTo(25, 6);
    expect(result.breakdown.islandPct).toBeCloseTo(25, 6);
  });

  it('pondera por área, no por número de caras', () => {
    // 3 unidades seguras y 1 crítica de área 3 → (3*1 + 3*0.3) / 6 = 0.65
    const result = computeSuccess(new Float32Array([3, 3]), new Uint8Array([0, 2]));
    expect(result.successPct).toBeCloseTo(65, 6);
    expect(result.breakdown.criticalPct).toBeCloseTo(50, 6);
  });

  it('las islas pesan 0', () => {
    const result = computeSuccess(new Float32Array([5, 5]), new Uint8Array([0, 3]));
    expect(result.successPct).toBeCloseTo(50, 6);
    expect(result.breakdown.islandPct).toBeCloseTo(50, 6);
  });

  it('área total 0 devuelve 0 % sin NaN', () => {
    const result = computeSuccess(new Float32Array([]), new Uint8Array([]));
    expect(result.successPct).toBe(0);
    expect(result.breakdown).toEqual({ safePct: 0, warnPct: 0, criticalPct: 0, islandPct: 0 });
  });
});
