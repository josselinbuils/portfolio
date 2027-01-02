import {
  normalLocal,
  positionLocal,
  step,
  texture,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import {
  CanvasTexture,
  DoubleSide,
  MeshPhysicalNodeMaterial,
  type Node,
  NodeBuilder,
  SRGBColorSpace,
  type Texture,
} from 'three/webgpu';

import {
  type Grain,
  GRAIN_LIGHT,
  GRAINS,
} from '@/apps/Garage/components/Race/helpers/grains';

import { type Part } from './createParts';
import { isClear, type MaterialName, MATERIALS } from './materials';

/** Of the screens, compared to a white sheet in the light of the garage. */
const SCREEN_LIGHT = 0.12;

type Builder = { addCode: (node: Node) => void; kernelBuilder?: Builder };

// The tracer builds each material apart: this version of three.js would leave its functions there
const builder = NodeBuilder.prototype as unknown as Builder;
const { addCode } = builder;
builder.addCode = function addCodeToKernel(this: Builder, node) {
  addCode.call(this.kernelBuilder ?? this, node);
};

/** What is printed is too small to change the light. */
const PRINTS: MaterialName[] = ['dial', 'screen', 'stitch'];

/** The color of a part alone. */
export function createColorMaterial(part: Part): MeshPhysicalNodeMaterial {
  return createLamp(part, getColor(part));
}

/** The color of a part alone, as if nothing was printed. */
export function createFlatMaterial(part: Part): MeshPhysicalNodeMaterial {
  return createLamp(part, getPlainColor(part));
}

/**
 * Red is what the grain of a part changes in its picture, as the race draws it:
 * one is nothing. Green is one, but on a mirror, which shows what is outside.
 */
export function createGrainMaterial(part: Part): MeshPhysicalNodeMaterial {
  const grain = GRAINS[part.material];

  return createLamp(
    part,
    vec3(
      grain ? getGrain(grain, part.material === 'woodLong') : 1,
      part.material === 'mirror' ? 0 : 1,
      0,
    ),
  );
}

/** Reflects the light in all directions, as if nothing was shiny. */
export function createMatteMaterial(part: Part): MeshPhysicalNodeMaterial {
  const material = new MeshPhysicalNodeMaterial({
    roughness: 1,
    side: DoubleSide,
    specularIntensity: 0,
  });
  material.colorNode = getPlainColor(part);

  return material;
}

/** As the race draws it, without its grain. */
export function createRealMaterial(part: Part): MeshPhysicalNodeMaterial {
  const { extensions, pbrMetallicRoughness } = MATERIALS[part.material];
  const { clearcoatFactor = 0, clearcoatRoughnessFactor = 0 } =
    extensions?.KHR_materials_clearcoat ?? {};
  const { specularFactor = 1 } = extensions?.KHR_materials_specular ?? {};
  const isLabel = part.material === 'label';
  const isGlass = isClear(part.material) && !isLabel;
  const material = new MeshPhysicalNodeMaterial({
    clearcoat: clearcoatFactor,
    clearcoatRoughness: clearcoatRoughnessFactor,
    metalness: pbrMetallicRoughness.metallicFactor,
    roughness: pbrMetallicRoughness.roughnessFactor,
    side: DoubleSide,
    specularIntensity: specularFactor,
    transmission: isGlass ? 1 : 0,
  });
  const color = getColor(part);

  if (part.material === 'screen') {
    material.colorNode = vec3(0.01);
    material.emissiveNode = color.mul(SCREEN_LIGHT);
  } else if (part.material === 'mirror') {
    // As bright as what is seen in it
    material.colorNode = vec3(1);
  } else {
    // The light goes through both sides of a glass
    material.colorNode = isGlass ? color.sqrt() : color;
  }
  showPrintOnly(material, part);

  return material;
}

/** Shows a color as it is, whatever the light. */
function createLamp(part: Part, color: Node<'vec3'>): MeshPhysicalNodeMaterial {
  const material = new MeshPhysicalNodeMaterial({
    color: '#000',
    side: DoubleSide,
    specularIntensity: 0,
  });
  material.emissiveNode = color;
  showPrintOnly(material, part);

  return material;
}

function createPictureTexture(picture: HTMLCanvasElement): Texture {
  const map = new CanvasTexture(picture);
  map.colorSpace = SRGBColorSpace;

  return fixVersion(map);
}

/** The tracer copies the textures, which changes their version: it would then add them again for each frame. */
function fixVersion(map: Texture): Texture {
  Object.defineProperty(map.source, 'version', {
    configurable: true,
    get: () => 1,
    set: () => {},
  });
  return map;
}

function getColor(part: Part): Node<'vec3'> {
  return part.picture ? getPicture(part).rgb : vertexColor().rgb;
}

/** Projected along the axis that the surface looks at the most. */
function getGrain(
  { createTexture, relief, size, tone }: Grain,
  isLong: boolean,
): Node<'float'> {
  const { x, y, z } = normalLocal.abs();
  const isSide = step(y.max(z), x);
  const isTop = step(z, y).mul(isSide.oneMinus());
  const isFacing = isSide.add(isTop).oneMinus();
  const [right, up, front] = [vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1)];
  const along = front
    .mul(isSide)
    .add((isLong ? front : right).mul(isTop))
    .add(right.mul(isFacing));
  const across = up
    .mul(isTop.oneMinus())
    .add((isLong ? right : front).mul(isTop));
  const grain = texture(
    fixVersion(createTexture()),
    vec2(positionLocal.dot(along), positionLocal.dot(across)).div(
      vec2(...size),
    ),
  )
    .sub(0.5)
    .mul(2);
  const slope = along.mul(grain.x).add(across.mul(grain.y)).mul(relief);

  return grain.z
    .mul(tone)
    .add(1)
    .mul(slope.dot(vec3(...GRAIN_LIGHT)).add(1));
}

function getPicture({ picture }: Part): Node<'vec4'> {
  return texture(createPictureTexture(picture!), uv());
}

function getPlainColor(part: Part): Node<'vec3'> {
  return PRINTS.includes(part.material) ? vec3(0.05) : getColor(part);
}

/** What is around the print of a label is not seen. */
function showPrintOnly(material: MeshPhysicalNodeMaterial, part: Part): void {
  if (part.material === 'label' && part.picture) {
    // Without any opacity here, the tracer would skip it
    material.opacity = 0.001;
    material.opacityNode = getPicture(part).a;
    material.transparent = true;
  }
}
