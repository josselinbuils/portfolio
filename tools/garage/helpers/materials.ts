/** By material. */
export type MaterialColors = Partial<Record<MaterialName, string[]>>;

export type MaterialName =
  | 'body'
  | 'clearGlass'
  | 'darkGlass'
  | 'glass'
  | 'matte'
  | 'metal'
  | 'mirror'
  | 'paint'
  | 'satin'
  | 'seenPaint';

/** In the words of glTF. */
export const MATERIALS: Record<MaterialName, object> = {
  body: getMaterial(0, 0.5),
  // Seen from inside, where it does not reflect much
  clearGlass: {
    ...getMaterial(0, 0.9, [1, 1, 1, 0.7]),
    alphaMode: 'BLEND',
    extensions: { KHR_materials_specular: { specularFactor: 0 } },
    name: 'glass',
  },
  // Nothing is behind
  darkGlass: {
    ...getMaterial(0, 0.05, [0.02, 0.025, 0.03, 1]),
    name: 'glass',
  },
  glass: { ...getMaterial(0, 0.03), alphaMode: 'BLEND' },
  matte: getMaterial(0, 0.9),
  metal: getMaterial(0.9, 0.34),
  mirror: getMaterial(1, 0.04),
  paint: { ...getMaterial(0, 0.35), ...getVarnish(1, 0.03) },
  satin: {
    ...getMaterial(0, 0.5),
    ...getVarnish(0.35, 0.35),
    name: 'paint',
  },
  // From the seat, where the sky would hide its color
  seenPaint: {
    ...getMaterial(0, 0.35),
    extensions: {
      ...getVarnish(0.12, 0.2).extensions,
      KHR_materials_specular: { specularFactor: 0.1 },
    },
    name: 'paint',
  },
};

/** What the colors of the CAD projects are made of, by vehicle. The others are the plain `body`. */
export const MATERIAL_COLORS: Record<string, MaterialColors> = {
  honda: {
    matte: [
      '#1c1c1d',
      '#2f3033',
      '#303136',
      '#3a3b3e',
      '#3b3536',
      '#4a4b51',
      '#a8abb1',
      '#cfcdc6',
      '#dad8d1',
    ],
    metal: ['#8b949a', '#9da0a3', '#a8a49e', '#d5d8dc', '#dfe4e8'],
    mirror: ['#8fa3b3'],
    paint: ['#0d0e10', '#26282b', '#eceeed'],
  },
  mazda: {
    matte: ['#1b1b1c', '#1b1b1d', '#232325', '#2a2b2d'],
    metal: ['#6a6d72', '#a9adb1', '#b9bdc1', '#cfd3d6', '#d5d8dc'],
    mirror: ['#aab4bb'],
    paint: ['#7a0a1c'],
  },
  triumph: {
    matte: ['#1c1c1d', '#1f2022'],
    metal: [
      '#7d7f82',
      '#8f9295',
      '#94806b',
      '#9a9c9e',
      '#a9acaf',
      '#aeb1b4',
      '#b4b7ba',
      '#d5d8dc',
    ],
    mirror: ['#aab4bb'],
    satin: ['#8b8d8f', '#b8141d', '#c3161f'],
  },
  yamaha: {
    matte: ['#1a1a1b', '#1c1c1d', '#1c1d1f'],
    metal: [
      '#8b8f94',
      '#8f9499',
      '#a3a9b0',
      '#b9bec4',
      '#c8cdd3',
      '#c9a85c',
      '#c9ccd0',
    ],
    mirror: ['#aeb8bf'],
    paint: ['#12182c', '#b6bcc3', '#d92f1c', '#eeeeec'],
  },
};

/** The base color multiplies the one of the bodies. */
function getMaterial(
  metallicFactor: number,
  roughnessFactor: number,
  baseColorFactor = [1, 1, 1, 1],
): object {
  return {
    doubleSided: true,
    pbrMetallicRoughness: { baseColorFactor, metallicFactor, roughnessFactor },
  };
}

function getVarnish(clearcoatFactor: number, clearcoatRoughnessFactor: number) {
  return {
    extensions: {
      KHR_materials_clearcoat: { clearcoatFactor, clearcoatRoughnessFactor },
    },
  };
}
