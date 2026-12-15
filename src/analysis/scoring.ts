import type { AnalysisBreakdown, Severity } from './types';

export interface ScoringResult {
  successPct: number;
  breakdown: AnalysisBreakdown;
}

// pesos por severidad: seguro 1.0, aviso 0.7, crítico 0.3, isla 0.0
const WEIGHTS: Record<Severity, number> = { 0: 1.0, 1: 0.7, 2: 0.3, 3: 0.0 };

/** Porcentaje de acierto ponderado por área (sin islas todavía: islandPct = 0). */
export function computeSuccess(
  faceAreas: Float32Array,
  faceSeverity: Uint8Array,
): ScoringResult {
  let safeArea = 0;
  let warnArea = 0;
  let criticalArea = 0;
  let islandArea = 0;

  const count = Math.min(faceAreas.length, faceSeverity.length);
  for (let i = 0; i < count; i++) {
    const area = faceAreas[i];
    switch (faceSeverity[i]) {
      case 0:
        safeArea += area;
        break;
      case 1:
        warnArea += area;
        break;
      case 2:
        criticalArea += area;
        break;
      default:
        islandArea += area;
        break;
    }
  }

  const totalArea = safeArea + warnArea + criticalArea + islandArea;
  if (totalArea <= 0) {
    return {
      successPct: 0,
      breakdown: { safePct: 0, warnPct: 0, criticalPct: 0, islandPct: 0 },
    };
  }

  const weighted =
    WEIGHTS[0] * safeArea +
    WEIGHTS[1] * warnArea +
    WEIGHTS[2] * criticalArea +
    WEIGHTS[3] * islandArea;

  return {
    successPct: (100 * weighted) / totalArea,
    breakdown: {
      safePct: (100 * safeArea) / totalArea,
      warnPct: (100 * warnArea) / totalArea,
      criticalPct: (100 * criticalArea) / totalArea,
      islandPct: (100 * islandArea) / totalArea,
    },
  };
}
