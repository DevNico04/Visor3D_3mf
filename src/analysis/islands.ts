import type { CriticalZone, Thresholds } from './types';

const BASE_TOLERANCE = 1e-4;

export interface IslandDetectionResult {
  islandFaces: Set<number>;
  zones: CriticalZone[];
}

/** Z mínimo global de la malla (base de impresión). */
export function computeBaseZ(positions: Float32Array): number {
  let min = Infinity;
  for (let i = 2; i < positions.length; i += 3) {
    const z = positions[i];
    if (z < min) min = z;
  }
  return Number.isFinite(min) ? min : 0;
}

/**
 * Detección de islas (sección 6.3 de features.md).
 *
 * Grafo de adyacencia: edgeKey(v1, v2) = min(v1,v2) * N + max(v1,v2) con
 * N = número de vértices. Para >1M de triángulos convendría sustituir el Map
 * por un Uint32Array + counting sort (futuro).
 *
 * Semillas: caras que tocan baseZ (con tolerancia 1e-4). BFS multi-source por
 * adyacencia desde esas semillas. Las caras seguras se marcan visitadas pero
 * no propagan el BFS: si propagaran, cualquier componente conexa con una
 * pared vertical quedaría soportada y nunca se detectarían islas (por
 * ejemplo, un cubo flotante). Las caras no visitadas (todas de aviso o
 * críticas) se agrupan en componentes conexas → CriticalZone con severidad 3.
 *
 * Modifica faceSeverity en sitio: marca 3 en las caras de isla.
 */
export function detectIslands(
  positions: Float32Array,
  indices: Uint32Array,
  faceSeverity: Uint8Array,
  baseZ: number,
  _thresholds?: Thresholds,
): IslandDetectionResult {
  const faceCount = Math.min(faceSeverity.length, Math.floor(indices.length / 3));
  const vertexCount = Math.floor(positions.length / 3);
  const islandFaces = new Set<number>();
  const zones: CriticalZone[] = [];
  if (faceCount === 0 || vertexCount === 0) return { islandFaces, zones };

  const N = vertexCount;
  const edgeMap = new Map<number, number[]>();

  const addEdge = (va: number, vb: number, face: number): void => {
    const key = va < vb ? va * N + vb : vb * N + va;
    const list = edgeMap.get(key);
    if (list) list.push(face);
    else edgeMap.set(key, [face]);
  };

  for (let f = 0; f < faceCount; f++) {
    const a = indices[f * 3];
    const b = indices[f * 3 + 1];
    const c = indices[f * 3 + 2];
    addEdge(a, b, f);
    addEdge(b, c, f);
    addEdge(c, a, f);
  }

  const visited = new Uint8Array(faceCount);
  const queue: number[] = [];
  const baseLimit = baseZ + BASE_TOLERANCE;

  for (let f = 0; f < faceCount; f++) {
    const i0 = indices[f * 3] * 3;
    const i1 = indices[f * 3 + 1] * 3;
    const i2 = indices[f * 3 + 2] * 3;
    const touchesBase =
      positions[i0 + 2] <= baseLimit ||
      positions[i1 + 2] <= baseLimit ||
      positions[i2 + 2] <= baseLimit;
    if (touchesBase) {
      visited[f] = 1;
      queue.push(f);
    } else if (faceSeverity[f] === 0) {
      // Soportada por sí misma: visitada, pero no expande el BFS.
      visited[f] = 1;
    }
  }

  // BFS multi-source desde las caras que tocan la base.
  let head = 0;
  while (head < queue.length) {
    const f = queue[head++];
    const a = indices[f * 3];
    const b = indices[f * 3 + 1];
    const c = indices[f * 3 + 2];
    for (let e = 0; e < 3; e++) {
      const va = e === 0 ? a : e === 1 ? b : c;
      const vb = e === 0 ? b : e === 1 ? c : a;
      const neighbors = edgeMap.get(va < vb ? va * N + vb : vb * N + va);
      if (!neighbors) continue;
      for (let k = 0; k < neighbors.length; k++) {
        const n = neighbors[k];
        if (!visited[n]) {
          visited[n] = 1;
          queue.push(n);
        }
      }
    }
  }

  // Componentes conexas de caras no visitadas → islas.
  const compQueue: number[] = [];
  for (let start = 0; start < faceCount; start++) {
    if (visited[start]) continue;

    visited[start] = 1;
    compQueue.length = 0;
    compQueue.push(start);

    let count = 0;
    let areaSum = 0;
    let wx = 0;
    let wy = 0;
    let wz = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    let vertexSum = 0;

    let head2 = 0;
    while (head2 < compQueue.length) {
      const f = compQueue[head2++];
      count++;
      islandFaces.add(f);
      faceSeverity[f] = 3;

      const i0 = indices[f * 3] * 3;
      const i1 = indices[f * 3 + 1] * 3;
      const i2 = indices[f * 3 + 2] * 3;
      const ax = positions[i0];
      const ay = positions[i0 + 1];
      const az = positions[i0 + 2];
      const bx = positions[i1];
      const by = positions[i1 + 1];
      const bz = positions[i1 + 2];
      const cx = positions[i2];
      const cy = positions[i2 + 1];
      const cz = positions[i2 + 2];

      const abx = bx - ax;
      const aby = by - ay;
      const abz = bz - az;
      const acx = cx - ax;
      const acy = cy - ay;
      const acz = cz - az;
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      const area = 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (area > 0) {
        areaSum += area;
        // Centroide de la cara = media de sus vértices, ponderado por área.
        wx += area * ((ax + bx + cx) / 3);
        wy += area * ((ay + by + cy) / 3);
        wz += area * ((az + bz + cz) / 3);
      }
      vx += ax + bx + cx;
      vy += ay + by + cy;
      vz += az + bz + cz;
      vertexSum += 3;

      const a = indices[f * 3];
      const b = indices[f * 3 + 1];
      const c = indices[f * 3 + 2];
      for (let e = 0; e < 3; e++) {
        const va = e === 0 ? a : e === 1 ? b : c;
        const vb = e === 0 ? b : e === 1 ? c : a;
        const neighbors = edgeMap.get(va < vb ? va * N + vb : vb * N + va);
        if (!neighbors) continue;
        for (let k = 0; k < neighbors.length; k++) {
          const n = neighbors[k];
          if (!visited[n]) {
            visited[n] = 1;
            compQueue.push(n);
          }
        }
      }
    }

    const centroid: [number, number, number] =
      areaSum > 0
        ? [wx / areaSum, wy / areaSum, wz / areaSum]
        : [vx / vertexSum, vy / vertexSum, vz / vertexSum];

    zones.push({
      id: 0,
      area: areaSum,
      centroid,
      severity: 3,
      faceCount: count,
    });
  }

  zones.sort((a, b) => b.area - a.area);
  for (let i = 0; i < zones.length; i++) zones[i].id = i;

  return { islandFaces, zones };
}
