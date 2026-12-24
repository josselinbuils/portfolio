import { type ViewType } from './interfaces/ViewType';

const NEMA_CREDIT = 'NEMA sample images';
const NLM_CREDIT =
  'Courtesy of the U.S. National Library of Medicine, Visible Human Project. May not reflect the most current or accurate data available from NLM.';

/** By dataset name, shown under the dataset. */
export const DATASET_CREDITS: Partial<Record<string, string>> = {
  BR3DFSE: NEMA_CREDIT,
  BRAINSAG: NEMA_CREDIT,
  'TG18-MM-2k-01': '© AAPM, TG18 test pattern',
  VHMCT1mm_Hip: NLM_CREDIT,
  'Visible-Human-Female-Head': `${NLM_CREDIT} Modified: resampled, scanner table removed.`,
};

export const VIEW_TYPE_LABELS: Record<ViewType, string> = {
  axial: 'Axial',
  bones: 'Bones',
  cinematic: 'Cinematic',
  coronal: 'Coronal',
  cut: 'Cut',
  engraving: 'Engraving',
  hologram: 'Hologram',
  layers: 'Layers',
  native: 'Native',
  oblique: 'Oblique',
  peel: 'Peel',
  sagittal: 'Sagittal',
  skin: 'Skin',
  tissues: 'Tissues',
  vessels: 'Vessels',
  xray: 'X-ray',
};

/** In the order of the menus. */
export const VIEW_TYPES_3D: readonly ViewType[] = [
  'bones',
  'skin',
  'tissues',
  'peel',
  'vessels',
  'cut',
  'cinematic',
  'layers',
  'hologram',
  'xray',
  'engraving',
];

/** The views that depend on a depth, from 0 to 1. */
export const DEPTHS: Partial<
  Record<
    ViewType,
    { defaultValue: number; end: string; label: string; start: string }
  >
> = {
  cut: {
    defaultValue: 0.4,
    end: 'Bottom',
    label: 'Height of the cut',
    start: 'Top',
  },
  peel: {
    defaultValue: 0.35,
    end: 'Bones',
    label: 'Depth, from the skin to the bones',
    start: 'Skin',
  },
};

export const VIEW_TYPES_WITH_ROTATION: readonly ViewType[] = [
  ...VIEW_TYPES_3D,
  'oblique',
];

export const ZOOM_MAX = 5;
export const ZOOM_MIN = 0.3;
