/**
 * Takes the pictures of the garage, in the console of the browser:
 *
 * const { savePictures } = await import('/tools/garage/savePictures.ts');
 * await savePictures();
 */
import {
  type Camera,
  Color,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type Texture,
} from 'three';
import { EquirectCamera } from 'three-gpu-pathtracer';
import { LinearToneMapping } from 'three/webgpu';

import { createPathTracer } from '@/apps/CAD/components/RenderDialog/helpers/createPathTracer';
import { type Point3 } from '@/apps/CAD/types/Feature';
import { PICTURE } from '@/apps/Garage/utils/getView';
import { toBlob } from '@/apps/shared/utils/toBlob';
import { type Size } from '@/platform/interfaces/Size';
import { download } from '@/platform/utils/download';

import { loadVehicles } from './helpers/loadVehicles';
import { createDaylight } from './helpers/scene/createDaylight';
import { createGarage } from './helpers/scene/createGarage';
import { createOutside } from './helpers/scene/createOutside';

/** In metres, like everything here but the parts of the garage. */
const OVERVIEW_CAMERA = createCamera(49.5, [-0.2, 1.4, 11.2], [-0.1, 1.15, 0]);
/** The one of `VehicleScene`, which draws the vehicle over the picture. */
const VEHICLE_CAMERA = createCamera(
  40.46,
  [0, 1.6, 8.6],
  [0, 1.6 - 0.049 * 8.6, 0],
);
/** From the place of the vehicle. */
const LIGHT_CAMERA = new EquirectCamera();
LIGHT_CAMERA.position.set(0, 0.8, 0.2);
/** From the seat of the driver of a car. */
const INSIDE_CAMERA = new EquirectCamera();
INSIDE_CAMERA.position.set(-1, 1.15, -0.54);

const EXPOSURE = 1.1;
/** The open door is right in front. */
const INSIDE_EXPOSURE = 0.9;
/** What one stands for in the picture of the light, as in `VehicleScene`. */
const LIGHT_INTENSITY = 16;
const INSIDE_SIZE = { height: 2048, width: 4096 };
const LIGHT_SIZE = { height: 1024, width: 2048 };
/** Of the pictures, compared to the units that the app places things with. */
const SCALE = 1.5;
const SIZE = { height: PICTURE.height * SCALE, width: PICTURE.width * SCALE };

/** The drafts are four times smaller, with more noise. */
export async function savePictures({ isDraft = false } = {}): Promise<void> {
  let hasFailed = false;
  const { denoiser, renderer, tracer } = await createPathTracer(() => {
    hasFailed = true;
  });
  const environment = createDaylight();
  const garage = createGarage(false);
  const garageWithBlackboard = createGarage(true);
  const vehicles = await loadVehicles();

  const savePicture = async (
    name: string,
    camera: Camera,
    objects: Object3D[],
    {
      background = new Color('#eaf3fa'),
      quality = 0.82,
      size = SIZE,
    }: { background?: Color | Texture; quality?: number; size?: Size } = {},
  ) => {
    const scene = new Scene().add(...objects);
    const scale = isDraft ? 0.25 : 1;

    scene.background = background;
    scene.environment = environment;
    scene.updateMatrixWorld();
    renderer.setSize(size.width * scale, size.height * scale, false);
    await tracer.setScene(scene, camera);

    do {
      await new Promise(requestAnimationFrame);

      if (hasFailed) {
        throw new Error('The graphics card gave up.');
      }
      tracer.renderSample();
    } while (!tracer.complete);

    download(
      `${name}.webp`,
      await toBlob(renderer.domElement, 'image/webp', quality),
    );
    console.log(name);
  };

  tracer.maxSamples = isDraft ? 20 : 100;
  // The page has nothing else to do
  tracer.targetFrameTime = 200;
  renderer.toneMappingExposure = EXPOSURE;
  await savePicture('garage', OVERVIEW_CAMERA, [garage, ...vehicles]);
  await savePicture('wall', VEHICLE_CAMERA, [garage]);
  await savePicture('board', VEHICLE_CAMERA, [garageWithBlackboard]);
  renderer.toneMappingExposure = INSIDE_EXPOSURE;
  await savePicture('inside', INSIDE_CAMERA, [garageWithBlackboard], {
    background: createOutside(),
    quality: 0.75,
    size: INSIDE_SIZE,
  });

  renderer.toneMapping = LinearToneMapping;
  renderer.toneMappingExposure = 1 / LIGHT_INTENSITY;
  await savePicture('light', LIGHT_CAMERA, [garageWithBlackboard], {
    background: environment,
    quality: 0.92,
    size: LIGHT_SIZE,
  });

  tracer.dispose();
  denoiser.dispose();
  await renderer.dispose();
}

function createCamera(
  fieldOfView: number,
  position: Point3,
  target: Point3,
): PerspectiveCamera {
  const camera = new PerspectiveCamera(
    fieldOfView,
    PICTURE.width / PICTURE.height,
  );
  camera.position.set(...position);
  camera.lookAt(...target);

  return camera;
}
