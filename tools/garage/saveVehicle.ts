/**
 * Makes the files of a vehicle for the Garage app, in the console of the
 * browser, from the project that is open in the CAD app:
 *
 * const { saveVehicle } = await import('/tools/garage/saveVehicle.ts');
 * await saveVehicle('honda');
 */
import { Vector3 } from 'three';

import { toBlob } from '@/apps/shared/utils/toBlob';
import { download } from '@/platform/utils/download';

import { bakeLight, FLOOR, getFloorLight } from './helpers/bakeLight';
import { createGlb } from './helpers/createGlb';
import { createParts } from './helpers/createParts';
import { createRaceNodes } from './helpers/createRaceNodes';
import { getBodies } from './helpers/getBodies';
import { MATERIAL_COLORS } from './helpers/materials';

export async function saveVehicle(id: string): Promise<void> {
  const bodies = getBodies();
  const materialColors = MATERIAL_COLORS[id] ?? {};
  const parts = createParts(bodies, materialColors, {
    errorMax: 0.6,
    errorRatio: 0.006,
    normalWeight: 1.2,
  });
  const floor = getFloorLight(parts);

  bakeLight(parts, floor);
  download(
    `${id}.glb`,
    await createGlb([{ name: id, parts, position: new Vector3() }]),
  );
  download(
    `${id}-race.glb`,
    await createGlb(createRaceNodes(id, bodies, materialColors, floor)),
  );
  download(
    `${id}-shade.webp`,
    await toBlob(drawFloor(floor), 'image/webp', 0.88),
  );
}

/** Seen from above, and white all around. */
function drawFloor(light: Float32Array): HTMLCanvasElement {
  const { height, width } = FLOOR;
  const isBorder = (index: number) =>
    index < width ||
    index >= (height - 1) * width ||
    index % width === 0 ||
    index % width === width - 1;
  const white = Math.min(...light.filter((_, index) => isBorder(index)));
  const canvas = document.createElement('canvas');
  const picture = new ImageData(width, height);

  light.forEach((value, index) => {
    picture.data.fill((255 * value) / white, 4 * index, 4 * index + 3);
    picture.data[4 * index + 3] = 255;
  });
  canvas.height = height;
  canvas.width = width;
  canvas.getContext('2d')!.putImageData(picture, 0, 0);

  return canvas;
}
