import * as THREE from 'three';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';

export async function loadFromFile(file: File): Promise<THREE.Group> {
  const buffer = await file.arrayBuffer();
  const loader = new ThreeMFLoader();
  return loader.parse(buffer);
}

export function loadFromUrl(url: string): Promise<THREE.Group> {
  const loader = new ThreeMFLoader();
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}
