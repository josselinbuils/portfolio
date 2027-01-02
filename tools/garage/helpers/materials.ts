/** By material. */
export type MaterialColors = Partial<Record<MaterialName, string[]>>;

export type MaterialName =
  | 'body'
  | 'carpet'
  | 'chrome'
  | 'darkGlass'
  | 'dial'
  | 'fabric'
  | 'glass'
  | 'gloss'
  | 'hardPlastic'
  | 'headliner'
  | 'label'
  | 'leather'
  | 'matte'
  | 'metal'
  | 'mirror'
  | 'paint'
  | 'rubber'
  | 'satin'
  | 'screen'
  | 'seenPaint'
  | 'silver'
  | 'softPlastic'
  | 'stitch'
  | 'tintedGlass'
  | 'windscreen'
  | 'wood'
  | 'woodLong';

/** In the words of glTF. */
type Look = {
  alphaMode?: string;
  doubleSided: boolean;
  extensions?: {
    KHR_materials_clearcoat?: {
      clearcoatFactor: number;
      clearcoatRoughnessFactor: number;
    };
    KHR_materials_specular?: { specularFactor: number };
  };
  name?: string;
  pbrMetallicRoughness: {
    baseColorFactor: number[];
    metallicFactor: number;
    roughnessFactor: number;
  };
};

export const MATERIALS: Record<MaterialName, Look> = {
  body: getMaterial(0, 0.5),
  carpet: getMaterial(0, 1),
  chrome: getMaterial(1, 0.08),
  // Nothing is behind
  darkGlass: {
    ...getMaterial(0, 0.05, [0.02, 0.025, 0.03, 1]),
    name: 'glass',
  },
  dial: { ...getMaterial(0, 0.6), ...getVarnish(1, 0.04) },
  fabric: getMaterial(0, 0.95),
  glass: { ...getMaterial(0, 0.03), alphaMode: 'BLEND' },
  gloss: getMaterial(0, 0.08),
  hardPlastic: getMaterial(0, 0.55),
  headliner: getMaterial(0, 1),
  label: { ...getMaterial(0, 0.5), alphaMode: 'BLEND' },
  leather: getMaterial(0, 0.5),
  matte: getMaterial(0, 0.9),
  metal: getMaterial(0.9, 0.34),
  mirror: getMaterial(1, 0.04),
  paint: { ...getMaterial(0, 0.35), ...getVarnish(1, 0.03) },
  rubber: getMaterial(0, 0.75),
  satin: {
    ...getMaterial(0, 0.5),
    ...getVarnish(0.35, 0.35),
    name: 'paint',
  },
  // Its glass does not shine much, to be read in the sun
  screen: {
    ...getMaterial(0, 0.06),
    extensions: { KHR_materials_specular: { specularFactor: 0.3 } },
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
  silver: getMaterial(0.9, 0.34),
  softPlastic: getMaterial(0, 0.62),
  stitch: getMaterial(0, 0.9),
  tintedGlass: { ...getMaterial(0, 0.05), alphaMode: 'BLEND' },
  windscreen: { ...getMaterial(0, 0.02), alphaMode: 'BLEND' },
  wood: getMaterial(0, 0.5),
  woodLong: getMaterial(0, 0.5),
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

/** What the bodies of the projects are made of inside, by vehicle: the first names that match. The others are as outside. */
export const CABIN_MATERIALS: Record<string, [MaterialName, RegExp][]> = {
  honda: [
    ['windscreen', /^(windscreen|(front|small) window (left|right))$/i],
    ['tintedGlass', /^rear (side )?window( left| right)?$/i],
    ['screen', /^(parking brake|power button) light$/i],
    ['label', /\b(light|mark)\b/i],
    ['stitch', /\bseam\b/i],
    ['wood', /^shelf/i],
    ['woodLong', /^console top$/i],
    ['gloss', /^(brake plate|gear plate|windscreen border)$/i],
    ['leather', /^console strap$/i],
    ['silver', /^(bench release|paddle|power button ring)/i],
    ['chrome', /^boot striker$/i],
    [
      'fabric',
      /^(bench (back|cushion|head|roll|side)|headrest|seat (back|cushion|flank|pocket))|door (armrest|top)/i,
    ],
    ['headliner', /^headlining$/i],
    ['carpet', /^(boot (floor$|ledge|wall)|carpet|floor mat|rear shelf)/i],
    ['rubber', /accelerator$|blade|brake pedal$|foot rest|mat$|seal/i],
    ['softPlastic', /^dashboard|door (bezel|lower)/i],
    [
      'hardPlastic',
      /^(belt|boot|brake|console|cowl|defroster|door sill|drive|foot well|gear|glove|heating|middle stack|mirror|park|pillar|pocket|power|seat|steering|wheel (housing|shell)|window corner)|door (lock|pull|sheet|speaker|switch)|^(front|rear) door (left|right)$|^rear wing|window switch/i,
    ],
  ],
  mazda: [
    ['windscreen', /^(door window (left|right)|windscreen)$/i],
    ['tintedGlass', /^rear window$/i],
    ['mirror', /^mirror glass/i],
    ['label', /^hazard sign$/i],
    ['silver', /^side cup ring$/i],
    ['leather', /^(armrest|seat (back|cushion))/i],
    ['fabric', /^belt (left|right)$/i],
    ['carpet', /^(bulkhead|floor mat|interior|rear shelf)/i],
    ['rubber', /foot rest|pedal|seal/i],
    ['softPlastic', /^(dash lower|door trim)/i],
    ['hardPlastic', /^(belt|console|mirror foot|rear frame|seat)/i],
  ],
};

/** What is behind is seen through it. */
export function isClear(material: MaterialName): boolean {
  return MATERIALS[material].alphaMode === 'BLEND';
}

/** The base color multiplies the one of the bodies. */
function getMaterial(
  metallicFactor: number,
  roughnessFactor: number,
  baseColorFactor = [1, 1, 1, 1],
): Look {
  return {
    doubleSided: true,
    pbrMetallicRoughness: { baseColorFactor, metallicFactor, roughnessFactor },
  };
}

function getVarnish(
  clearcoatFactor: number,
  clearcoatRoughnessFactor: number,
): Required<Pick<Look, 'extensions'>> {
  return {
    extensions: {
      KHR_materials_clearcoat: { clearcoatFactor, clearcoatRoughnessFactor },
    },
  };
}
