import { create } from 'zustand/react';

import { type Feature, type SketchShape } from '../types/Feature';
import { type Model } from '../types/Model';
import { type Selection } from '../types/Selection';
import { createHistory, type History } from '../utils/history';
import { loadDocument } from '../utils/savedDocument';
import { SAMPLE_FEATURES } from './sampleFeatures';

export type SketchTool = 'select' | SketchShape['type'];

type CADState = {
  /** Feature being created or edited, with its own undo history. */
  draft?: History<Feature>;
  history: History<Feature[]>;
  isBusy: boolean;
  isPickingPlane: boolean;
  isSelectingBodies: boolean;
  isWireframe: boolean;
  message?: string;
  /** Undefined until the kernel is loaded. */
  model?: Model;
  selectedFeatureId?: string;
  selectedShapeIndex?: number;
  selection: Selection[];
  sketchTool: SketchTool;
  toggledIds: string[];
};

const savedDocument = loadDocument() ?? {
  features: SAMPLE_FEATURES,
  toggledIds: [],
};

export const useCADStore = create<CADState>(() => ({
  history: createHistory(savedDocument.features),
  isBusy: false,
  isPickingPlane: false,
  isSelectingBodies: false,
  isWireframe: false,
  selection: [],
  sketchTool: 'select',
  toggledIds: savedDocument.toggledIds,
}));
