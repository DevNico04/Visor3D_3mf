export type Severity = 0 | 1 | 2 | 3; // 0=safe, 1=warn, 2=critical, 3=island

export interface Thresholds {
  safeAngleDeg: number;
  warnAngleDeg: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  safeAngleDeg: 45,
  warnAngleDeg: 50,
};

export interface AnalysisInput {
  positions: Float32Array; // copia transferible, 3 floats por vértice
  indices: Uint32Array; // 3 índices por triángulo
  thresholds: Thresholds;
}

export interface CriticalZone {
  id: number;
  area: number; // mm²
  centroid: [number, number, number];
  severity: Severity;
  faceCount: number;
}

export interface AnalysisBreakdown {
  safePct: number;
  warnPct: number;
  criticalPct: number;
  islandPct: number;
}

export interface AnalysisResult {
  successPct: number; // 0..100
  breakdown: AnalysisBreakdown;
  faceSeverity: Uint8Array; // 1 byte por triángulo
  zones: CriticalZone[];
  totalArea: number;
  durationMs: number;
}

export interface WorkerRequest {
  input: AnalysisInput;
}

export type WorkerResponse = { result: AnalysisResult } | { error: string };
