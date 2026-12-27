import { deserializeShape, type Shape3D } from 'replicad';

import { type FileFormat } from '../../types/Feature';
import { type ImportedSolid } from './ImportedSolid';
import { meshToSolids } from './meshToSolid/meshToSolids';
import { importStep } from './step/importStep';
import { type NamedMesh, read3MF } from './threeMF/read3MF';

/** To change when the conversion does. */
const CACHE_VERSION = 2;
const CACHE_PREFIX = 'cad-editor-solids-';
const MAX_CACHED_FILES = 10;

export async function importFile(
  format: FileFormat,
  dataUrl: string,
): Promise<ImportedSolid[]> {
  const blob = await (await fetch(dataUrl)).blob();

  if (format === 'step') {
    return importStep(blob);
  }
  const data = await blob.arrayBuffer();
  const meshes: (Pick<NamedMesh, 'look' | 'name'> & {
    coordinates: ArrayBuffer | Float32Array;
  })[] = format === '3mf' ? await read3MF(data) : [{ coordinates: data }];
  const solids = await convertMeshes(
    data,
    meshes.map(({ coordinates }) => coordinates),
  );

  return meshes.flatMap(({ look, name }, index) =>
    solids[index].map((solid) => ({ look, name, solid })),
  );
}

/** The conversion can be long, so the browser keeps its result. */
async function convertMeshes(
  data: ArrayBuffer,
  meshes: (ArrayBuffer | Float32Array)[],
): Promise<Shape3D[][]> {
  const cache = await openCache();

  if (!cache) {
    return meshes.map(meshToSolids);
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const url = `/${hash.join('-')}`;
  const response = await cache.match(url);

  if (response) {
    return ((await response.json()) as string[][]).map((mesh) =>
      mesh.map((solid) => deserializeShape(solid) as Shape3D),
    );
  }
  const solids = meshes.map(meshToSolids);

  try {
    await cache.put(
      url,
      Response.json(
        solids.map((mesh) => mesh.map((solid) => solid.serialize())),
      ),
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
    const name = `${CACHE_PREFIX}${CACHE_VERSION}`;
    const oldNames = (await caches.keys()).filter(
      (other) => other.startsWith(CACHE_PREFIX) && other !== name,
    );
    await Promise.all(oldNames.map((oldName) => caches.delete(oldName)));

    return await caches.open(name);
  } catch {
    // Converted again each time
  }
}
