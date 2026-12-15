import type { Severity, Thresholds } from './types';

const RAD_TO_DEG = 180 / Math.PI;

export interface NormalsAndSeverityResult {
  faceSeverity: Uint8Array;
  faceAreas: Float32Array;
  totalArea: number;
}

/**
 * Calcula el área y la severidad de cada triángulo según su ángulo de voladizo.
 * Sin asignaciones dentro del bucle: variables locales y arrays preasignados.
 */
export function computeNormalsAndSeverity(
  positions: Float32Array,
  indices: Uint32Array,
  thresholds: Thresholds,
): NormalsAndSeverityResult {
  const faceCount = Math.floor(indices.length / 3);
  const faceSeverity = new Uint8Array(faceCount);
  const faceAreas = new Float32Array(faceCount);
  const safeAngleDeg = thresholds.safeAngleDeg;
  const warnAngleDeg = thresholds.warnAngleDeg;
  let totalArea = 0;

  for (let f = 0; f < faceCount; f++) {
    const i0 = indices[f * 3] * 3;
    const i1 = indices[f * 3 + 1] * 3;
    const i2 = indices[f * 3 + 2] * 3;

    const ax = positions[i0];
    const ay = positions[i0 + 1];
    const az = positions[i0 + 2];
    const abx = positions[i1] - ax;
    const aby = positions[i1 + 1] - ay;
    const abz = positions[i1 + 2] - az;
    const acx = positions[i2] - ax;
    const acy = positions[i2 + 1] - ay;
    const acz = positions[i2 + 2] - az;

    // n = cross(b - a, c - a)
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;

    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const area = 0.5 * len;
    faceAreas[f] = area;
    totalArea += area;

    let severity: Severity = 0;
    if (len > 0) {
      // dot = n.z con la normal normalizada; Z-up.
      const dot = nz / len;
      if (dot < 0) {
        // Cara hacia abajo: ángulo de voladizo = asin(-dot) en grados.
        const overhangAngle = Math.asin(Math.min(-dot, 1)) * RAD_TO_DEG;
        if (overhangAngle <= safeAngleDeg) {
          severity = 0;
        } else if (overhangAngle <= warnAngleDeg) {
          severity = 1;
        } else {
          severity = 2;
        }
      }
    }
    faceSeverity[f] = severity;
  }

  return { faceSeverity, faceAreas, totalArea };
}
