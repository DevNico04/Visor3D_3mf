import * as THREE from 'three';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const MAIN_MODEL_PATH = '3D/3dmodel.model';
const EXTERNAL_OBJECTS_PREFIX = '3D/Objects/';

export async function loadFromFile(file: File): Promise<THREE.Group> {
  const buffer = await file.arrayBuffer();
  return parse3mf(buffer);
}

export type DownloadProgress = (loadedBytes: number, totalBytes: number) => void;

/** Descarga un .3mf con XHR para informar del progreso real de la descarga. */
export function loadFromUrl(url: string, onProgress?: DownloadProgress): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.responseType = 'arraybuffer';
    xhr.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(event.loaded, event.total);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response instanceof ArrayBuffer) {
        try {
          resolve(parse3mf(xhr.response));
        } catch (error) {
          reject(error);
        }
      } else {
        reject(new Error(`HTTP ${xhr.status} al descargar ${url}`));
      }
    };
    xhr.onerror = () => reject(new Error(`Error de red al descargar ${url}`));
    xhr.onabort = () => reject(new Error(`Descarga cancelada: ${url}`));
    xhr.send();
  });
}

function parse3mf(buffer: ArrayBuffer): THREE.Group {
  const loader = new ThreeMFLoader();
  return loader.parse(inlineProductionObjects(buffer));
}

/**
 * Bambu Studio guarda los objetos en archivos aparte (3D/Objects/*.model)
 * y los referencia con p:path (extensión "production"). El ThreeMFLoader de
 * three.js no soporta p:path, así que fusionamos esos objetos en el modelo
 * principal antes de parsear.
 */
export function inlineProductionObjects(buffer: ArrayBuffer): ArrayBuffer {
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(new Uint8Array(buffer));
  } catch {
    // ZIP inválido: que el loader lance el error legible.
    return buffer;
  }

  const mainFile = zip[MAIN_MODEL_PATH];
  if (!mainFile) return buffer;

  const mainDoc = parseXml(strFromU8(mainFile));
  const resources = mainDoc.getElementsByTagName('resources')[0];
  if (!resources) return buffer;

  const components = Array.from(mainDoc.getElementsByTagName('component')).filter(
    (component) => getPathAttr(component) !== null,
  );
  // Los componentes pueden estar anidados en objetos referenciados; buscamos
  // también los de los submodelos solo cuando el principal usa p:path.
  if (components.length === 0) return buffer;

  let counter = 0;
  const importedByEntry = new Map<string, Map<string, string>>();
  const importing = new Set<string>();

  const importModel = (entryName: string): Map<string, string> => {
    const cached = importedByEntry.get(entryName);
    if (cached) return cached;
    if (importing.has(entryName)) {
      throw new Error(`Ciclo de referencias en el 3MF (${entryName})`);
    }
    const file = zip[entryName];
    if (!file) {
      throw new Error(`Falta el objeto externo ${entryName} en el archivo 3MF`);
    }
    const document2 = parseXml(strFromU8(file));
    const modelResources = document2.getElementsByTagName('resources')[0];
    const objects = modelResources
      ? Array.from(modelResources.getElementsByTagName('object'))
      : [];
    if (objects.length === 0) {
      throw new Error(`El objeto externo ${entryName} no tiene geometría`);
    }

    importing.add(entryName);
    const idMap = new Map<string, string>();
    for (const object of objects) {
      const oldId = object.getAttribute('id');
      if (oldId !== null) idMap.set(oldId, `prod_${counter++}`);
    }

    for (const object of objects) {
      const oldId = object.getAttribute('id');
      const clone = mainDoc.importNode(object, true) as Element;
      if (oldId !== null) clone.setAttribute('id', idMap.get(oldId)!);

      const nestedComponents = Array.from(clone.getElementsByTagName('component'));
      for (const nested of nestedComponents) {
        const nestedPath = getPathAttr(nested);
        const nestedOldId = nested.getAttribute('objectid');
        if (nestedPath !== null) {
          const targetEntry = stripLeadingSlash(nestedPath);
          const nestedMap = importModel(targetEntry);
          if (nestedOldId !== null && nestedMap.has(nestedOldId)) {
            nested.setAttribute('objectid', nestedMap.get(nestedOldId)!);
          }
          removePathAttr(nested);
        } else if (nestedOldId !== null && idMap.has(nestedOldId)) {
          nested.setAttribute('objectid', idMap.get(nestedOldId)!);
        }
      }

      resources.appendChild(clone);
    }

    importing.delete(entryName);
    importedByEntry.set(entryName, idMap);
    return idMap;
  };

  for (const component of components) {
    const extPath = getPathAttr(component);
    const oldId = component.getAttribute('objectid');
    if (extPath === null || oldId === null) continue;
    const entryName = stripLeadingSlash(extPath);
    const idMap = importModel(entryName);
    const newId = idMap.get(oldId);
    if (newId === undefined) {
      throw new Error(`El componente ${oldId} no existe en ${entryName}`);
    }
    component.setAttribute('objectid', newId);
    removePathAttr(component);
  }

  // Los objetos externos ya están copiados: no hace falta rezipparlos.
  const resultEntries: Record<string, Uint8Array> = {};
  for (const [name, data] of Object.entries(zip)) {
    if (name.startsWith(EXTERNAL_OBJECTS_PREFIX)) continue;
    resultEntries[name] =
      name === MAIN_MODEL_PATH ? strToU8(new XMLSerializer().serializeToString(mainDoc)) : data;
  }

  return zipToArrayBuffer(zipSync(resultEntries, { level: 0 }));
}

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('XML inválido dentro del 3MF');
  }
  return doc;
}

function getPathAttr(element: Element): string | null {
  for (const attr of Array.from(element.attributes)) {
    if (attr.localName === 'path') return attr.value;
  }
  return null;
}

function removePathAttr(element: Element): void {
  for (const attr of Array.from(element.attributes)) {
    if (attr.localName === 'path') element.removeAttributeNode(attr);
  }
}

function stripLeadingSlash(path: string): string {
  return path.replace(/^\/+/, '');
}

function zipToArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}
