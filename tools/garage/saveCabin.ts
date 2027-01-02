/**
 * Makes the files of the inside of a car for the Garage app, in the console of
 * the browser, from the project that is open in the CAD app:
 *
 * const { saveCabin } = await import('/tools/garage/saveCabin.ts');
 * await saveCabin('honda');
 *
 * Or only some of them, each in a few minutes:
 *
 * await saveCabin('honda', { names: ['cabin', 'light'] });
 */
import {
  Color,
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  Group,
  type Material,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  Vector3,
} from 'three';

import {
  DARK,
  SOFT_START,
} from '@/apps/Garage/components/Race/helpers/loadCabin';
import { FRONT, WHEEL, WHOLE } from '@/apps/Garage/utils/surroundings';
import { VEHICLES } from '@/apps/Garage/vehicles';
import { toBlob } from '@/apps/shared/utils/toBlob';
import { type Size } from '@/platform/interfaces/Size';
import { download } from '@/platform/utils/download';

import { AreaCamera } from './helpers/AreaCamera';
import { createDirections } from './helpers/bakeLight';
import { createCabinNodes } from './helpers/createCabinNodes';
import { createGlb } from './helpers/createGlb';
import {
  createColorMaterial,
  createFlatMaterial,
  createGrainMaterial,
  createMatteMaterial,
  createRealMaterial,
} from './helpers/createMaterial';
import { type Part } from './helpers/createParts';
import { type NamedBody } from './helpers/createRaceNodes';
import { createStudio } from './helpers/createStudio';
import { getBodies } from './helpers/getBodies';
import { isClear } from './helpers/materials';
import { removeHiddenTriangles } from './helpers/removeHiddenTriangles';
import { createDaylight } from './helpers/scene/createDaylight';
import { createGarage } from './helpers/scene/createGarage';
import { createOutside } from './helpers/scene/createOutside';

/** In pixels, of the sharp picture: what is around is less sharp. */
const EDGE = 40;
/** In metres, for the head to move in a headset. */
const EYE_MARGIN = 0.1;
/** Of two pictures in one: what is around a car is much brighter than its inside. */
const EXPOSURES = { inside: 6, outside: 1 };
/** What the eyes make of a light: the sun and the dark get closer to the middle. */
const LIGHT_CURVE = { darkest: 0.05, middle: 0.8, power: 0.6 };
/** What the light of the race is divided by, for its picture. */
const LIGHT_MAX = 1.6;
/** In pixels, cut from the pictures: their noise is not cleaned well there. */
const MARGIN = 32;
/** What turns in front of the others. */
const MOVING = ['engine needle', 'speed needle', 'steering wheel'];
const PICTURES = {
  inside: { area: WHOLE, height: 2048, quality: 0.82, width: 4096 },
  'inside-front': { area: FRONT, height: 2208, quality: 0.9, width: 4096 },
  light: { area: WHOLE, height: 1536, quality: 0.9, width: 3072 },
  'light-wheel': { area: WHEEL, height: 1536, quality: 0.9, width: 1536 },
};
const SAMPLES = 128;

/** From the top, in linear light. */
type Picture = Size & { pixels: Float32Array };

type PictureName = keyof typeof PICTURES;

export async function saveCabin(
  id: string,
  {
    bodies = getBodies(),
    isDraft = false,
    names = [...(Object.keys(PICTURES) as PictureName[]), 'cabin'],
  }: {
    bodies?: NamedBody[];
    isDraft?: boolean;
    names?: (PictureName | 'cabin')[];
  } = {},
): Promise<void> {
  const { cabin, stand } = VEHICLES.find((vehicle) =>
    vehicle.id.startsWith(id),
  )!;
  const eye = new Vector3(...cabin!.eye);
  const nodes = createCabinNodes(id, bodies);
  const studio = await createStudio(isDraft ? 16 : SAMPLES);
  const outside = createOutside();
  const insideLight = {
    background: outside,
    environment: createDaylight(),
  };
  const raceLight = {
    background: new Color('#000'),
    environment: createEvenSky(outside),
  };

  const park = (car: Group) => {
    car.position.set(stand.x, 0, stand.z);
    car.rotation.y = stand.turn;
  };
  /** What the camera at the back of the car sees, as a mirror would show it. */
  const takeRearPicture = async (canvas: HTMLCanvasElement): Promise<void> => {
    const { height, width } = canvas;
    const context = canvas.getContext('2d')!;
    const camera = new PerspectiveCamera(20, width / height);
    const car = new Group().add(camera);

    // It looks at -z, which is the back of the car
    camera.position.set(0, 1, -2);
    park(car);
    await studio.takePicture(
      Object.assign(new Scene().add(car, createGarage(true)), insideLight),
      camera,
      canvas,
    );
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(studio.renderer.domElement, 0, 0);
  };
  /** From the seat of the car, at its place in the garage. */
  const takePicture = async (
    name: PictureName,
    createMaterial: (part: Part) => Material,
    light: Partial<Scene> = {},
  ): Promise<Picture> => {
    const { area, height, width } = PICTURES[name];
    const scale = isDraft ? 0.25 : 1;
    const marginX = (MARGIN * area.width) / (width * scale);
    const marginY = (MARGIN * area.height) / (height * scale);
    const size = {
      height: height * scale + 2 * MARGIN,
      width: width * scale + 2 * MARGIN,
    };
    const isInside = name.startsWith('inside');
    const isReal = createMaterial === createRealMaterial;
    const camera = new AreaCamera({
      height: area.height + 2 * marginY,
      width: area.width + 2 * marginX,
      x: area.x - marginX,
      y: area.y - marginY,
    });
    const car = new Group();
    /** Each one is long to prepare. */
    const materials = new Map<HTMLCanvasElement | string, Material>();
    const scene = new Scene().add(car);

    for (const node of nodes) {
      // What is behind what turns is seen sooner or later
      if (name !== 'light' || !MOVING.includes(node.name)) {
        for (const part of node.parts) {
          if (
            isReal ||
            !isClear(part.material) ||
            (isInside && part.material === 'label')
          ) {
            const key = part.picture ?? part.material;

            if (!materials.has(key)) {
              materials.set(key, createMaterial(part));
            }
            car.add(new Mesh(part.geometry, materials.get(key)));
          }
        }
      }
    }
    camera.position.copy(eye);
    park(car.add(camera));

    if (isReal) {
      scene.add(createGarage(true));
    }
    Object.assign(scene, light);
    await studio.takePicture(scene, camera, size);

    return { ...size, pixels: await studio.readPixels() };
  };

  const mirrorPicture = nodes
    .find(({ name }) => name === 'mirror')
    ?.parts.find(({ material }) => material === 'screen')?.picture;

  if (mirrorPicture) {
    await takeRearPicture(mirrorPicture);
  }
  for (const name of names) {
    // The last one, since it takes away what the others need
    if (name === 'cabin') {
      const directions = createDirections(24);
      removeHiddenTriangles(
        nodes.flatMap(({ parts }) => parts),
        [new Vector3(), ...directions].map((direction) =>
          direction.multiplyScalar(EYE_MARGIN).add(eye),
        ),
      );
      const seenNodes = nodes
        .map((node) => ({
          ...node,
          parts: node.parts.filter(({ geometry }) => geometry.index!.count > 0),
        }))
        .filter(({ parts }) => parts.length > 0);
      download(`${id}-cabin.glb`, await createGlb(seenNodes));
    } else {
      const canvas = name.startsWith('inside')
        ? drawInside(
            await takePicture(name, createRealMaterial, insideLight),
            await takePicture(name, createColorMaterial),
            await takePicture(name, createGrainMaterial),
          )
        : drawLight(
            await takePicture(name, createMatteMaterial, raceLight),
            await takePicture(name, createFlatMaterial),
          );

      if (name === 'inside') {
        softenPoles(canvas);
      } else if (name === 'inside-front') {
        fadeEdges(canvas);
      }
      download(
        `${id}-${name}.webp`,
        await toBlob(canvas, 'image/webp', PICTURES[name].quality),
      );
    }
  }
  await studio.dispose();
}

/** The same one all around, since the car turns below it. */
function createEvenSky({ image }: DataTexture): DataTexture {
  const { height, width } = image;
  const data = Float32Array.from(image.data as Float32Array);

  for (let row = 0; row < height; row++) {
    for (let channel = 0; channel < 4; channel++) {
      const start = 4 * row * width + channel;
      let sum = 0;

      for (let column = 0; column < width; column++) {
        sum += data[start + 4 * column];
      }
      for (let column = 0; column < width; column++) {
        data[start + 4 * column] = sum / width;
      }
    }
  }
  const sky = new DataTexture(data, width, height, RGBAFormat, FloatType);
  sky.mapping = EquirectangularReflectionMapping;
  sky.needsUpdate = true;

  return sky;
}

/** What is through the glass, or in a mirror, is exposed on its own. */
function drawInside(
  inside: Picture,
  colors: Picture,
  grains: Picture,
): HTMLCanvasElement {
  const { darkest, middle, power } = LIGHT_CURVE;
  const surface = new Color();
  const added = new Color();

  return drawPixels(inside, (color, pixel) => {
    const [grain, share] = grains.pixels.subarray(pixel);
    color.fromArray(inside.pixels, pixel);
    surface.fromArray(colors.pixels, pixel);
    color.add(
      added.copy(surface).multiplyScalar((share * darkest) / EXPOSURES.inside),
    );

    const mean = getLuminance(color);
    const tone = getLuminance(surface);
    const saturation =
      1 -
      Math.min(surface.r, surface.g, surface.b) /
        Math.max(surface.r, surface.g, surface.b, 1e-4);
    const light = (EXPOSURES.inside * share * mean) / Math.max(tone, 0.01);
    const curve = (Math.max(light, darkest) / middle) ** (power - 1);

    // The eyes get used to the color of a light, which is seen on what is gray
    color
      .lerp(
        surface.multiplyScalar(mean / Math.max(tone, 1e-4)),
        0.75 * share * (1 - saturation),
      )
      .multiplyScalar(
        EXPOSURES.inside * share * grain * curve +
          EXPOSURES.outside * (1 - share),
      );
    color.multiplyScalar(
      MathUtils.clamp(getLuminance(color) / DARK.start, 0.001, 1) **
        -DARK.power,
    );
    softenLight(color);
    return 1;
  });
}

/** The light that each surface gets: what it sends back, without its color. */
function drawLight(light: Picture, colors: Picture): HTMLCanvasElement {
  const surface = new Color();
  const drawing = drawPixels(light, (color, pixel) => {
    color.fromArray(light.pixels, pixel);
    surface.fromArray(colors.pixels, pixel);

    // The light of a dark color is not known well: it is then white
    const mean = getLuminance(color) / Math.max(getLuminance(surface), 1e-4);
    color.setRGB(
      getRatio(color.r, surface.r, mean),
      getRatio(color.g, surface.g, mean),
      getRatio(color.b, surface.b, mean),
    );
    // The eyes get used to the color of a light
    const gray = getLuminance(color);
    color.lerp(surface.setRGB(gray, gray, gray), 0.75);

    // What is half a surface is half black
    return Number(colors.pixels[pixel + 3] > 0.95);
  });
  const { height, width } = drawing;
  const canvas = document.createElement('canvas');
  canvas.height = height;
  canvas.width = width;

  const context = canvas.getContext('2d')!;
  // Goes on around the surfaces, without any dark edge
  for (const radius of [64, 16, 4, 1]) {
    context.filter = `blur(${radius}px)`;

    for (let layer = 0; layer < 6; layer++) {
      context.drawImage(drawing, 0, 0);
    }
  }
  context.filter = 'none';
  context.drawImage(drawing, 0, 0);

  return canvas;
}

/** From the linear color that is set for each pixel, and the opacity that is returned, without the margin. */
function drawPixels(
  { height, pixels, width }: Picture,
  setColor: (color: Color, pixel: number) => number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const picture = new ImageData(width, height);
  const color = new Color();
  canvas.height = height - 2 * MARGIN;
  canvas.width = width - 2 * MARGIN;

  for (let pixel = 0; pixel < pixels.length; pixel += 4) {
    const opacity = setColor(color, pixel);
    const { b, g, r } = color.convertLinearToSRGB();
    picture.data.set([255 * r, 255 * g, 255 * b, 255 * opacity], pixel);
  }
  canvas.getContext('2d')!.putImageData(picture, -MARGIN, -MARGIN);

  return canvas;
}

function fadeEdges(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d')!;
  const { height, width } = canvas;
  context.filter = `blur(${EDGE}px)`;
  context.globalCompositeOperation = 'destination-in';
  context.fillRect(3 * EDGE, 3 * EDGE, width - 6 * EDGE, height - 6 * EDGE);
}

function getLuminance({ b, g, r }: Color): number {
  return 0.21 * r + 0.72 * g + 0.07 * b;
}

function getRatio(light: number, surface: number, mean: number): number {
  const doubt = 0.01;
  return (light + doubt * mean) / (surface + doubt) / LIGHT_MAX;
}

/** As the race does: `NeutralToneMapping` would leave nothing of the dark colors. */
function softenLight(color: Color): void {
  const peak = Math.max(color.r, color.g, color.b);

  if (peak > SOFT_START) {
    const newPeak = 1 - (1 - SOFT_START) ** 2 / (peak + 1 - 2 * SOFT_START);
    const fade = 1 - 1 / (0.15 * (peak - newPeak) + 1);
    color
      .multiplyScalar(newPeak / peak)
      .lerp(new Color(newPeak, newPeak, newPeak), fade);
  }
}

/** Near the top and the bottom of what is all around, the pixels are narrower than what they show. */
function softenPoles(canvas: HTMLCanvasElement): void {
  const { height, width } = canvas;
  const context = canvas.getContext('2d')!;
  const row = document.createElement('canvas');
  row.height = 1;
  row.width = width;
  const rowContext = row.getContext('2d')!;

  for (let y = 0; y < height; y++) {
    const seen = Math.ceil(width * Math.sin((Math.PI * (y + 0.5)) / height));
    rowContext.clearRect(0, 0, width, 1);
    rowContext.drawImage(canvas, 0, y, width, 1, 0, 0, seen, 1);
    context.drawImage(row, 0, 0, seen, 1, 0, y, width, 1);
  }
}
