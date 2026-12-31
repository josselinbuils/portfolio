import { create } from 'zustand/react';

import { createHistory, type History } from '@/apps/shared/utils/history';

import { type Scene3D } from '../components/Viewport/helpers/Scene3D';
import {
  type BasePlane,
  type FaceRef,
  type Feature,
  type FeatureOf,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../types/Feature';
import { type Measure, type MeasuredItem } from '../types/Measure';
import { type Body, type Model } from '../types/Model';
import { type PrintProblem, type PrintReport } from '../types/PrintReport';
import { type Selection } from '../types/Selection';
import { loadDocument, type SavedDocument } from '../utils/savedDocument';
import { type ConstraintType } from '../utils/sketchConstraints';
import { type TracedPicture } from '../utils/tracePicture/tracePicture';
import { loadFirstSample } from './loadFirstSample';
import { SAMPLE_FEATURES } from './sampleFeatures';

/** Only the sample still has a polyline, the sketches are drawn with lines. */
export type DrawingTool = Exclude<SketchShape['type'], 'polyline'>;

export type PrintCheck = PrintReport & { body: Body };

export type Section = {
  isFlipped: boolean;
  offset: number;
  plane: BasePlane | FaceRef;
};

export type SketchTool =
  | 'fillet'
  | 'project'
  | 'select'
  | 'size'
  | 'trim'
  | ConstraintType
  | DrawingTool;

type CADState = {
  /** Feature being created or edited, with its own undo history. */
  draft?: History<Feature>;
  /** Size whose value is being typed. The index is the one it has among the constraints. */
  editedSize?: {
    index: number;
    /** Edited sketch with the typed value, which it only takes at the end. */
    preview?: FeatureOf<'sketch'>;
    size: SketchSize;
  };
  history: History<Feature[]>;
  isBusy: boolean;
  /** While the kernel looks for a shorter timeline. */
  isCleaningUp: boolean;
  /** The next body that is clicked gives its color to the painted one. */
  isPickingColor: boolean;
  isPickingPlane: boolean;
  /** Whether a realistic picture is being made. */
  isRendering: boolean;
  isSectionOpen: boolean;
  isSelectingBodies: boolean;
  isWireframe: boolean;
  /** Items being measured, only while the tool is open. */
  measurement?: { items: MeasuredItem[]; result?: Measure };
  /** What went wrong. */
  message?: string;
  /** Undefined until the kernel is loaded. */
  model?: Model;
  /** Group that was just made, whose name is being typed. */
  newGroupId?: string;
  /** What was done, until the document changes. */
  notice?: string;
  /** Of the printer, in millimetres. */
  nozzle: number;
  /** Body whose look is being changed. */
  paintedBodyId?: string;
  /** The last report, with the body it is about. */
  printCheck?: PrintCheck;
  /** Body that is checked before being printed, only while the tool is open. */
  printedBodyId?: string;
  /** Undefined while there is no 3D view. */
  scene?: Scene3D;
  /** Hides a part of the bodies, which are not changed. */
  section?: Section;
  selectedConstraintIndex?: number;
  /** Parts of the edited sketch. */
  selectedEntities: SketchEntity[];
  selectedFeatureId?: string;
  /** Among the ones of the step being edited. */
  selectedHoleIndex?: number;
  selection: Selection[];
  /** Turns the view to what would go wrong. Undefined while no body is checked. */
  showPrintProblem?: (problem: PrintProblem) => void;
  sketchTool: SketchTool;
  toggledIds: string[];
  /** What the picture tool draws. */
  tracedPicture?: TracedPicture;
};

const savedDocument: SavedDocument = (await loadDocument()) ??
  (await loadFirstSample()) ?? { features: SAMPLE_FEATURES, toggledIds: [] };

export const useCADStore = create<CADState>(() => ({
  draft: savedDocument.draft && createHistory(savedDocument.draft),
  history: createHistory(savedDocument.features),
  isBusy: false,
  isCleaningUp: false,
  isPickingColor: false,
  isPickingPlane: false,
  isRendering: false,
  isSectionOpen: false,
  isSelectingBodies: false,
  isWireframe: false,
  nozzle: 0.4,
  selectedEntities: [],
  selection: [],
  sketchTool: 'select',
  toggledIds: savedDocument.toggledIds,
}));
