/**
 * Makes the files of a vehicle for the Garage app, in the console of the
 * browser, from the project that is open in the CAD app:
 *
 * const { saveVehicle } = await import('/tools/garage/saveVehicle.ts');
 * await saveVehicle('honda');
 */
import { Vector3 } from 'three';

import { useCADStore } from '@/apps/CAD/store/useCADStore';
import { getBodyName } from '@/apps/CAD/utils/features';
import { VEHICLES } from '@/apps/Garage/vehicles';
import { toBlob } from '@/apps/shared/utils/toBlob';
import { download } from '@/platform/utils/download';

import { bakeLight, FLOOR, getFloorLight } from './helpers/bakeLight';
import { createCabinNodes } from './helpers/createCabinNodes';
import { createGlb } from './helpers/createGlb';
import { createParts } from './helpers/createParts';
import { createRaceNodes } from './helpers/createRaceNodes';
import { MATERIAL_COLORS } from './helpers/materials';

export async function saveVehicle(id: string): Promise<void> {
  const { history, scene } = useCADStore.getState();
  const bodies = (scene?.visibleBodies ?? []).map((shownBody) => ({
    ...shownBody,
    name: getBodyName(history.present, shownBody.body.id),
  }));

  if (bodies.length === 0) {
    throw new Error('Open the project of the vehicle in the CAD app first.');
  }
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
    createGlb([{ name: id, parts, position: new Vector3() }]),
  );
  download(
    `${id}-race.glb`,
    createGlb(createRaceNodes(id, bodies, materialColors, floor)),
  );
  const cabin = VEHICLES.find(({ id: other }) => other.startsWith(id))?.cabin;

  if (cabin) {
    download(
      `${id}-cabin.glb`,
      createGlb(
        createCabinNodes(
          bodies,
          materialColors,
          floor,
          new Vector3(...cabin.eye),
        ),
      ),
    );
  }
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
