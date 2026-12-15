import { computeNormalsAndSeverity } from './angles';
import { computeBaseZ, detectIslands } from './islands';
import { computeSuccess } from './scoring';
import type { AnalysisResult, WorkerRequest, WorkerResponse } from './types';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const ctx = self as unknown as WorkerScope;

ctx.onmessage = (event: MessageEvent<WorkerRequest>) => {
  try {
    const start = performance.now();
    const { positions, indices, thresholds } = event.data.input;
    const { faceSeverity, faceAreas, totalArea } = computeNormalsAndSeverity(
      positions,
      indices,
      thresholds,
    );
    const baseZ = computeBaseZ(positions);
    const { zones } = detectIslands(positions, indices, faceSeverity, baseZ, thresholds);
    const { successPct, breakdown } = computeSuccess(faceAreas, faceSeverity);
    const result: AnalysisResult = {
      successPct,
      breakdown,
      faceSeverity,
      zones,
      totalArea,
      durationMs: performance.now() - start,
    };
    const response: WorkerResponse = { result };
    ctx.postMessage(response, [faceSeverity.buffer]);
  } catch (error) {
    const response: WorkerResponse = {
      error: error instanceof Error ? error.message : String(error),
    };
    ctx.postMessage(response);
  }
};
