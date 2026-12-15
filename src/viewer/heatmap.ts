import * as THREE from 'three';

/** Paleta de la sección 7.3: seguro, aviso, crítico, isla. */
export const HEATMAP_PALETTE = [0x22c55e, 0xeab308, 0xf97316, 0xef4444] as const;

interface HeatmapBackup {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
}

const backups = new WeakMap<THREE.Mesh, HeatmapBackup>();

/**
 * Colorea la malla cara por cara según faceSeverity (1 byte por triángulo).
 * Pasa la geometría a no indexada para que cada cara tenga sus 3 vértices
 * propios con color uniforme; guarda la geometría y el material originales
 * para restaurarlos con removeHeatmap.
 */
export function applyHeatmap(
  mesh: THREE.Mesh,
  faceSeverity: ArrayLike<number>,
  palette: readonly number[] = HEATMAP_PALETTE,
): void {
  let backup = backups.get(mesh);
  if (!backup) {
    backup = { geometry: mesh.geometry, material: mesh.material };
    backups.set(mesh, backup);
  }

  const source = backup.geometry.index
    ? backup.geometry.toNonIndexed()
    : backup.geometry.clone();
  const pos = source.getAttribute('position');
  const vertexCount = pos ? pos.count : 0;
  const faceCount = Math.min(faceSeverity.length, Math.floor(vertexCount / 3));
  const colors = new Float32Array(vertexCount * 3);
  const color = new THREE.Color();

  for (let f = 0; f < faceCount; f++) {
    const hex = palette[faceSeverity[f]] ?? palette[0];
    color.setHex(hex);
    for (let k = 0; k < 3; k++) {
      const o = (f * 3 + k) * 3;
      colors[o] = color.r;
      colors[o + 1] = color.g;
      colors[o + 2] = color.b;
    }
  }
  source.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // Libera la geometría de heatmap anterior si se reaplica.
  if (mesh.geometry !== backup.geometry) mesh.geometry.dispose();
  const previousMaterial = mesh.material;
  mesh.geometry = source;
  mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true });
  if (previousMaterial !== backup.material) {
    if (Array.isArray(previousMaterial)) {
      for (const m of previousMaterial) m.dispose();
    } else {
      previousMaterial.dispose();
    }
  }
}

/** Restaura la geometría y el material originales del mesh. */
export function removeHeatmap(mesh: THREE.Mesh): void {
  const backup = backups.get(mesh);
  if (!backup) return;
  if (mesh.geometry !== backup.geometry) mesh.geometry.dispose();
  if (mesh.material !== backup.material) {
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) m.dispose();
    } else {
      mesh.material.dispose();
    }
  }
  mesh.geometry = backup.geometry;
  mesh.material = backup.material;
  backups.delete(mesh);
}
