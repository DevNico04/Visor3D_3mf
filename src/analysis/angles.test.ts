import { describe, expect, it } from 'vitest';
import { computeNormalsAndSeverity } from './angles';
import { DEFAULT_THRESHOLDS } from './types';

/**
 * Triángulo con normal (0, cos θ, -sin θ): dot = -sin θ, así que su ángulo de
 * voladizo es exactamente θ grados.
 */
function triangleAtOverhangDeg(angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, -Math.sin(rad), -Math.cos(rad)]);
  const indices = new Uint32Array([0, 1, 2]);
  return { positions, indices };
}

function analyzeSingleTriangle(angleDeg: number) {
  const { positions, indices } = triangleAtOverhangDeg(angleDeg);
  return computeNormalsAndSeverity(positions, indices, DEFAULT_THRESHOLDS);
}

/** Cubo de lado 10 apoyado en z = 0, con las 12 caras exteriores. */
function cube() {
  const p = [
    // x, y, z
    0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, // base (z=0)
    0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10, // tapa (z=10)
  ];
  const positions = new Float32Array(p);
  const quads: Array<[number, number, number, number]> = [
    [4, 5, 6, 7], // tapa (hacia arriba)
    [3, 2, 1, 0], // base (hacia abajo)
    [0, 1, 5, 4], // y = 0
    [2, 3, 7, 6], // y = 10
    [0, 3, 7, 4], // x = 0
    [1, 2, 6, 5], // x = 10
  ];
  const idx: number[] = [];
  for (const [a, b, c, d] of quads) idx.push(a, b, c, a, c, d);
  return { positions, indices: new Uint32Array(idx) };
}

describe('computeNormalsAndSeverity', () => {
  it('cubo: paredes verticales seguras, tapa segura y base crítica', () => {
    const { positions, indices } = cube();
    const result = computeNormalsAndSeverity(positions, indices, DEFAULT_THRESHOLDS);

    expect(result.faceSeverity.length).toBe(12);
    expect(result.totalArea).toBeCloseTo(600, 4);
    expect(result.faceAreas[0]).toBeCloseTo(50, 4);

    // Tapa (2 caras) y 8 caras laterales verticales → seguras.
    const safeCount = result.faceSeverity.filter((s) => s === 0).length;
    const criticalCount = result.faceSeverity.filter((s) => s === 2).length;
    expect(safeCount).toBe(10);
    // Base horizontal hacia abajo: 90° > 50° → crítica.
    expect(criticalCount).toBe(2);
  });

  it('plano horizontal boca abajo es crítico y boca arriba es seguro', () => {
    const down = new Float32Array([0, 0, 0, 10, 10, 0, 10, 0, 0]);
    const up = new Float32Array([0, 0, 0, 10, 0, 0, 10, 10, 0]);
    const idx = new Uint32Array([0, 1, 2]);

    const downResult = computeNormalsAndSeverity(down, idx, DEFAULT_THRESHOLDS);
    expect(downResult.faceSeverity[0]).toBe(2);
    expect(downResult.totalArea).toBeCloseTo(50, 4);

    const upResult = computeNormalsAndSeverity(up, idx, DEFAULT_THRESHOLDS);
    expect(upResult.faceSeverity[0]).toBe(0);
  });

  it('plano vertical es seguro (ángulo de voladizo 0°)', () => {
    const positions = new Float32Array([0, 0, 0, 10, 0, 0, 0, 0, 10]);
    const indices = new Uint32Array([0, 1, 2]);
    const result = computeNormalsAndSeverity(positions, indices, DEFAULT_THRESHOLDS);
    expect(result.faceSeverity[0]).toBe(0);
    expect(result.totalArea).toBeCloseTo(50, 4);
  });

  it('clasifica por umbral 45°/50°', () => {
    expect(analyzeSingleTriangle(30).faceSeverity[0]).toBe(0);
    expect(analyzeSingleTriangle(45).faceSeverity[0]).toBe(0);
    expect(analyzeSingleTriangle(46).faceSeverity[0]).toBe(1);
    expect(analyzeSingleTriangle(50).faceSeverity[0]).toBe(1);
    expect(analyzeSingleTriangle(51).faceSeverity[0]).toBe(2);
    expect(analyzeSingleTriangle(90).faceSeverity[0]).toBe(2);
  });

  it('usa los umbrales recibidos', () => {
    const rad = (25 * Math.PI) / 180;
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, -Math.sin(rad), -Math.cos(rad)]);
    const indices = new Uint32Array([0, 1, 2]);
    const result = computeNormalsAndSeverity(positions, indices, {
      safeAngleDeg: 20,
      warnAngleDeg: 28,
    });
    expect(result.faceSeverity[0]).toBe(1);
  });

  it('triángulo degenerado: área 0 y seguro', () => {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]);
    const indices = new Uint32Array([0, 1, 2]);
    const result = computeNormalsAndSeverity(positions, indices, DEFAULT_THRESHOLDS);
    expect(result.faceSeverity[0]).toBe(0);
    expect(result.faceAreas[0]).toBe(0);
    expect(result.totalArea).toBe(0);
  });
});
