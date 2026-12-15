import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeNormalsAndSeverity } from './angles';
import { computeBaseZ, detectIslands } from './islands';
import { computeSuccess } from './scoring';
import { DEFAULT_THRESHOLDS } from './types';

interface RawMesh {
  positions: number[];
  indices: number[];
}

/** Caja cerrada con caras exteriores, entre (x0,y0,z0) y (x1,y1,z1). */
function addBox(mesh: RawMesh, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
  const base = mesh.positions.length / 3;
  const verts: Array<[number, number, number]> = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  for (const v of verts) mesh.positions.push(v[0], v[1], v[2]);
  const quads: Array<[number, number, number, number]> = [
    [0, 3, 2, 1], // base (-z)
    [4, 5, 6, 7], // tapa (+z)
    [0, 1, 5, 4], // y = y0
    [2, 3, 7, 6], // y = y1
    [3, 0, 4, 7], // x = x0
    [1, 2, 6, 5], // x = x1
  ];
  for (const [a, b, c, d] of quads) {
    mesh.indices.push(base + a, base + b, base + c, base + a, base + c, base + d);
  }
}

/** Une vértices con la misma posición (necesario para que dos cajas tocadas sean adyacentes). */
function weld(mesh: RawMesh): { positions: Float32Array; indices: Uint32Array } {
  const map = new Map<string, number>();
  const positions: number[] = [];
  const indices = new Uint32Array(mesh.indices.length);
  for (let i = 0; i < mesh.indices.length; i++) {
    const v = mesh.indices[i] * 3;
    const key = `${mesh.positions[v]},${mesh.positions[v + 1]},${mesh.positions[v + 2]}`;
    let id = map.get(key);
    if (id === undefined) {
      id = positions.length / 3;
      map.set(key, id);
      positions.push(mesh.positions[v], mesh.positions[v + 1], mesh.positions[v + 2]);
    }
    indices[i] = id;
  }
  return { positions: new Float32Array(positions), indices };
}

function runAnalysis(positions: Float32Array, indices: Uint32Array) {
  const { faceSeverity, faceAreas, totalArea } = computeNormalsAndSeverity(
    positions,
    indices,
    DEFAULT_THRESHOLDS,
  );
  const baseZ = computeBaseZ(positions);
  const islands = detectIslands(positions, indices, faceSeverity, baseZ, DEFAULT_THRESHOLDS);
  const scoring = computeSuccess(faceAreas, faceSeverity);
  return { faceSeverity, faceAreas, totalArea, baseZ, islands, scoring };
}

function sphereMesh(): { positions: Float32Array; indices: Uint32Array } {
  const geo = new THREE.IcosahedronGeometry(5, 2);
  const pos = geo.getAttribute('position');
  const positions: number[] = [];
  for (let i = 0; i < pos.count; i++) positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  const idx = geo.index;
  const indices: number[] = [];
  if (idx) for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i));
  else for (let i = 0; i < pos.count; i++) indices.push(i);
  geo.dispose();
  const mesh = { positions, indices };
  const welded = weld(mesh);
  // Apoyar la esfera en z = 0.
  let minZ = Infinity;
  for (let i = 2; i < welded.positions.length; i += 3) {
    if (welded.positions[i] < minZ) minZ = welded.positions[i];
  }
  for (let i = 2; i < welded.positions.length; i += 3) welded.positions[i] -= minZ;
  return welded;
}

describe('detectIslands', () => {
  it('esfera apoyada en la base: sin islas', () => {
    const { positions, indices } = sphereMesh();
    const r = runAnalysis(positions, indices);
    expect(r.islands.islandFaces.size).toBe(0);
    expect(r.islands.zones).toEqual([]);
    expect(r.scoring.breakdown.islandPct).toBe(0);
  });

  it('dos cubos separados: el cubo superior es una isla', () => {
    const mesh: RawMesh = { positions: [], indices: [] };
    addBox(mesh, 0, 0, 0, 10, 10, 10); // cubo inferior apoyado
    addBox(mesh, 0, 0, 20, 10, 10, 30); // cubo superior flotante
    const { positions, indices } = weld(mesh);
    const r = runAnalysis(positions, indices);

    expect(r.islands.zones.length).toBe(1);
    const zone = r.islands.zones[0];
    // Cara inferior del cubo superior: 10 x 10 = 100 mm², 2 triángulos.
    expect(zone.area).toBeCloseTo(100, 4);
    expect(zone.faceCount).toBe(2);
    expect(zone.severity).toBe(3);
    expect(zone.id).toBe(0);
    expect(zone.centroid[0]).toBeCloseTo(5, 4);
    expect(zone.centroid[1]).toBeCloseTo(5, 4);
    expect(zone.centroid[2]).toBeCloseTo(20, 4);

    // Las caras de la isla quedan marcadas con severidad 3.
    let marked = 0;
    for (const f of r.islands.islandFaces) {
      expect(r.faceSeverity[f]).toBe(3);
      marked++;
    }
    expect(marked).toBe(2);

    // El scoring baja al añadir islas: el área de la isla pesa 0.
    expect(r.scoring.breakdown.islandPct).toBeGreaterThan(0);
    const withoutIslands = computeSuccess(
      r.faceAreas,
      r.faceSeverity.map((s) => (s === 3 ? 2 : s)) as Uint8Array,
    );
    expect(r.scoring.successPct).toBeLessThan(withoutIslands.successPct);
  });

  it('voladizo en L con pared apoyada en la base: sin islas, cara inferior crítica', () => {
    const mesh: RawMesh = { positions: [], indices: [] };
    // Pared en dos tramos para que la arista z=14 sea compartida con el brazo
    addBox(mesh, 0, 0, 0, 2, 10, 14); // pared inferior (apoyada)
    addBox(mesh, 0, 0, 14, 2, 10, 16); // pared superior
    addBox(mesh, 2, 0, 14, 10, 10, 16); // brazo horizontal
    const { positions, indices } = weld(mesh);
    const r = runAnalysis(positions, indices);

    expect(r.islands.zones.length).toBe(0);
    expect(r.islands.islandFaces.size).toBe(0);
    // La cara inferior del brazo (x de 2 a 10) sigue siendo crítica (2).
    let criticalUnderArm = 0;
    for (let f = 0; f < r.faceSeverity.length; f++) {
      if (r.faceSeverity[f] !== 2) continue;
      const i0 = indices[f * 3] * 3;
      const i1 = indices[f * 3 + 1] * 3;
      const i2 = indices[f * 3 + 2] * 3;
      const zs = [positions[i0 + 2], positions[i1 + 2], positions[i2 + 2]];
      const avgX = (positions[i0] + positions[i1] + positions[i2]) / 3;
      // Solo la cara inferior del brazo (x > 2); la base de la pared superior
      // (x de 0 a 2) también es crítica a z=14.
      if (avgX > 2 && zs.every((z) => Math.abs(z - 14) < 1e-4)) criticalUnderArm++;
    }
    expect(criticalUnderArm).toBe(2);
  });

  it('voladizo en L flotante: la cara inferior del brazo es isla', () => {
    const mesh: RawMesh = { positions: [], indices: [] };
    addBox(mesh, 0, 0, 8, 2, 10, 16); // pared vertical flotante
    addBox(mesh, 2, 0, 14, 10, 10, 16); // brazo horizontal
    const { positions, indices } = weld(mesh);
    const r = runAnalysis(positions, indices);

    // La cara inferior del brazo (fuera de la pared) es una isla: 8 x 10 = 80 mm².
    expect(r.islands.zones.length).toBe(1);
    const zone = r.islands.zones[0];
    expect(zone.area).toBeCloseTo(80, 4);
    expect(zone.faceCount).toBe(2);
    expect(zone.id).toBe(0);
    expect(zone.centroid[0]).toBeCloseTo(6, 4);
    expect(zone.centroid[1]).toBeCloseTo(5, 4);
    expect(zone.centroid[2]).toBeCloseTo(14, 4);
  });

  it('malla vacía: sin islas', () => {
    const r = detectIslands(
      new Float32Array(0),
      new Uint32Array(0),
      new Uint8Array(0),
      0,
      DEFAULT_THRESHOLDS,
    );
    expect(r.zones).toEqual([]);
    expect(r.islandFaces.size).toBe(0);
  });
});
