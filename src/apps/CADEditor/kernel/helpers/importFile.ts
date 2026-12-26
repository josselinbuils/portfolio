import { deserializeShape, importSTEP, type Shape3D } from 'replicad';

import { type FileFormat } from '../../types/Feature';
import { meshToSolids } from './meshToSolid/meshToSolids';

/** To change when the conversion does. */
const CACHE_NAME = 'cad-editor-solids-1';
const MAX_CACHED_FILES = 10;

export async function importFile(
  format: FileFormat,
  dataUrl: string,
): Promise<Shape3D[]> {
  const blob = await (await fetch(dataUrl)).blob();

  return format === 'step'
    ? (await importSTEP(blob)).solids
    : convertMesh(await blob.arrayBuffer());
}

/** The conversion can be long, so the browser keeps its result. */
async function convertMesh(data: ArrayBuffer): Promise<Shape3D[]> {
  const cache = await openCache();

  if (!cache) {
    return meshToSolids(data);
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const url = `/${hash.join('-')}`;
  const response = await cache.match(url);

  if (response) {
    return ((await response.json()) as string[]).map(
      (solid) => deserializeShape(solid) as Shape3D,
    );
  }
  const solids = meshToSolids(data);

  try {
    await cache.put(
      url,
      Response.json(solids.map((solid) => solid.serialize())),
    );
    const oldKeys = (await cache.keys()).slice(0, -MAX_CACHED_FILES);
    await Promise.all(oldKeys.map((key) => cache.delete(key)));
  } catch {
    // There is no room left
  }
  return solids;
}

/** Returns undefined when the browser refuses to store anything. */
async function openCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    // Converted again each time
  }
}
