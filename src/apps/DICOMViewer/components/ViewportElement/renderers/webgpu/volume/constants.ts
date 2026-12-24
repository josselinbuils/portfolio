import { type ViewType } from '@/apps/DICOMViewer/interfaces/ViewType';

export const AIR_HU = -1000;

/** The depth texture stores mm under the skin, from 0 to this value. */
export const MAX_DEPTH_MM = 64;

/**
 * The transfer functions are made for a torso: any scan is scaled to this size,
 * the median one of its sides in mm.
 */
export const REFERENCE_SIZE_MM = 460;

/** Same values as in common.wgsl. */
export const MODES = {
  bones: 0,
  cinematic: 7,
  cinematicLayers: 8,
  cut: 5,
  layers: 3,
  peel: 4,
  skin: 1,
  tissues: 6,
  vessels: 2,
};

export type VolumeView = {
  entryPoint: string;
  /** The image is shown as it is without this. */
  exposure?: number;
  mode: number;
  /** While the camera moves, for the views that are too slow for it. */
  movingView?: VolumeView;
  /** Images averaged once the camera is still. */
  samples: number;
};

export const VOLUME_VIEWS: Partial<Record<ViewType, VolumeView>> = {
  bones: surfaces(MODES.bones),
  cinematic: cinematic(MODES.cinematic, MODES.vessels),
  cut: surfaces(MODES.cut),
  engraving: { entryPoint: 'engraving', mode: MODES.bones, samples: 32 },
  hologram: {
    entryPoint: 'hologram',
    exposure: 1.3,
    mode: MODES.bones,
    samples: 16,
  },
  layers: cinematic(MODES.cinematicLayers, MODES.layers),
  peel: surfaces(MODES.peel),
  skin: surfaces(MODES.skin),
  tissues: {
    entryPoint: 'tissues',
    exposure: 1.2,
    mode: MODES.tissues,
    samples: 32,
  },
  vessels: surfaces(MODES.vessels),
  xray: { entryPoint: 'xray', mode: MODES.bones, samples: 16 },
};

function cinematic(mode: number, movingMode: number): VolumeView {
  return {
    entryPoint: 'cinematic',
    exposure: 1,
    mode,
    movingView: surfaces(movingMode),
    samples: 256,
  };
}

function surfaces(mode: number): VolumeView {
  return { entryPoint: 'surfaces', exposure: 1, mode, samples: 16 };
}
