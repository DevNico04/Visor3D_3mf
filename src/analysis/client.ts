import * as THREE from 'three';
import AnalysisWorker from './analysis.worker?worker';
import type {
  AnalysisResult,
  Thresholds,
  WorkerRequest,
  WorkerResponse,
} from './types';

interface QueuedJob {
  positions: Float32Array;
  indices: Uint32Array;
  thresholds: Thresholds;
  resolve: (result: AnalysisResult) => void;
  reject: (error: Error) => void;
}

/** Extrae copias transferibles de posiciones e índices de una geometría. */
export function extractGeometryArrays(geometry: THREE.BufferGeometry): {
  positions: Float32Array;
  indices: Uint32Array;
} {
  const positionAttr = geometry.getAttribute('position');
  const positionCount = positionAttr ? positionAttr.count : 0;
  const positions = new Float32Array(positionCount * 3);
  if (positionAttr) {
    for (let i = 0; i < positionCount; i++) {
      positions[i * 3] = positionAttr.getX(i);
      positions[i * 3 + 1] = positionAttr.getY(i);
      positions[i * 3 + 2] = positionAttr.getZ(i);
    }
  }

  const indexAttr = geometry.getIndex();
  if (indexAttr) {
    const indices = new Uint32Array(indexAttr.count);
    for (let i = 0; i < indexAttr.count; i++) indices[i] = indexAttr.getX(i);
    return { positions, indices };
  }

  // Geometría no indexada: índices secuenciales [0, 1, 2, ...].
  const indices = new Uint32Array(positionCount);
  for (let i = 0; i < positionCount; i++) indices[i] = i;
  return { positions, indices };
}

export interface MergedGeometryPart {
  mesh: THREE.Mesh;
  /** Índice del primer triángulo de este mesh en la geometría fusionada. */
  faceStart: number;
  faceCount: number;
}

/**
 * Fusiona todos los Mesh del grupo en una sola geometría en coordenadas de
 * mundo (aplicando matrixWorld), lista para analizar. Devuelve también el
 * rango de caras de cada mesh para poder aplicar el heatmap por mesh.
 */
export function mergeObjectGeometryWithParts(root: THREE.Object3D): {
  geometry: THREE.BufferGeometry;
  parts: MergedGeometryPart[];
} {
  root.updateWorldMatrix(true, true);

  const parts: Array<{
    mesh: THREE.Mesh;
    pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
    idx: THREE.BufferAttribute | null;
  }> = [];
  let vertexCount = 0;
  let indexCount = 0;

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const idx = mesh.geometry.getIndex();
    parts.push({ mesh, pos, idx });
    vertexCount += pos.count;
    indexCount += idx ? idx.count : pos.count;
  });

  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  const mergedParts: MergedGeometryPart[] = [];
  const v = new THREE.Vector3();
  let vertexOffset = 0;
  let indexOffset = 0;

  for (const { mesh, pos, idx } of parts) {
    const base = vertexOffset;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      positions[(vertexOffset + i) * 3] = v.x;
      positions[(vertexOffset + i) * 3 + 1] = v.y;
      positions[(vertexOffset + i) * 3 + 2] = v.z;
    }
    const count = idx ? idx.count : pos.count;
    if (idx) {
      for (let i = 0; i < count; i++) indices[indexOffset + i] = base + idx.getX(i);
    } else {
      for (let i = 0; i < count; i++) indices[indexOffset + i] = base + i;
    }
    mergedParts.push({ mesh, faceStart: indexOffset / 3, faceCount: Math.floor(count / 3) });
    vertexOffset += pos.count;
    indexOffset += count;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return { geometry, parts: mergedParts };
}

/** Igual que mergeObjectGeometryWithParts, solo que devuelve la geometría. */
export function mergeObjectGeometry(root: THREE.Object3D): THREE.BufferGeometry {
  return mergeObjectGeometryWithParts(root).geometry;
}

/** Cliente del Worker de análisis: reutiliza un Worker persistente y encola. */
export class AnalysisClient {
  private worker: Worker | null = null;
  private busy = false;
  private disposed = false;
  private current: QueuedJob | null = null;
  private readonly queue: QueuedJob[] = [];

  /** Analiza una geometría y devuelve el resultado. */
  analyze(geometry: THREE.BufferGeometry, thresholds: Thresholds): Promise<AnalysisResult> {
    if (this.disposed) return Promise.reject(new Error('AnalysisClient está cerrado'));
    const { positions, indices } = extractGeometryArrays(geometry);
    return new Promise<AnalysisResult>((resolve, reject) => {
      this.queue.push({ positions, indices, thresholds, resolve, reject });
      this.pump();
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const error = new Error('AnalysisClient está cerrado');
    if (this.current) {
      this.current.reject(error);
      this.current = null;
    }
    for (const job of this.queue.splice(0)) job.reject(error);
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.busy = false;
  }

  private ensureWorker(): Worker {
    if (!this.worker) {
      const worker = new AnalysisWorker();
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const job = this.current;
        this.current = null;
        this.busy = false;
        if (job) {
          if ('result' in event.data) job.resolve(event.data.result);
          else job.reject(new Error(event.data.error));
        }
        this.pump();
      };
      worker.onerror = (event) => {
        const message = event.message || 'Error en el Worker de análisis';
        console.error('Worker de análisis:', event);
        const job = this.current;
        this.current = null;
        this.busy = false;
        if (job) job.reject(new Error(message));
        // El Worker queda inservible: se descarta para crear uno nuevo.
        this.worker?.terminate();
        this.worker = null;
        this.pump();
      };
      this.worker = worker;
    }
    return this.worker;
  }

  private pump(): void {
    if (this.busy || this.disposed) return;
    const job = this.queue.shift();
    if (!job) return;
    const worker = this.ensureWorker();
    this.busy = true;
    this.current = job;
    const request: WorkerRequest = {
      input: {
        positions: job.positions,
        indices: job.indices,
        thresholds: job.thresholds,
      },
    };
    worker.postMessage(request, [job.positions.buffer, job.indices.buffer]);
  }
}
