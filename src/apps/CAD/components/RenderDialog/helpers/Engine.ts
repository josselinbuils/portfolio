import { type PerspectiveCamera, type Scene, type Texture } from 'three';

import { type Studio } from './studios';

/** Draws a picture that gets better at each frame. */
export type Engine = {
  canvas: HTMLCanvasElement;
  dispose: () => void;
  /** Returns how much is done, up to 1. */
  drawFrame: () => number;
  setStage: (stage: Stage) => Promise<void>;
  /** Starts again once something has moved. */
  update: () => void;
};

/** What there is to draw. */
export type Stage = {
  camera: PerspectiveCamera;
  environment: Texture;
  scene: Scene;
  studio: Studio;
};

export const PICTURE_SIZE = { height: 1000, width: 1600 };
