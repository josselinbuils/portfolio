import { createGUID } from '@/platform/utils/createGUID';
import { download } from '@/platform/utils/download';

import { kernelClient } from '../kernel/kernelClient';
import {
  type BasePlane,
  type EdgeRef,
  type Feature,
  type FeatureType,
  type FileFormat,
  type SketchShape,
} from '../types/Feature';
import { type Selection } from '../types/Selection';
import { applyDraft, getBodyName, isVisible } from '../utils/features';
import {
  commit,
  createHistory,
  type History,
  redo,
  undo,
} from '../utils/history';
import { saveDocument } from '../utils/savedDocument';
import { createEdgeRef, createFaceRef } from '../utils/topologyRefs';
import { createFeature, getFeatureName } from './createFeature';
import { type SketchTool, useCADStore } from './useCADStore';

/** State without any current operation. */
const IDLE = {
  draft: undefined,
  isPickingPlane: false,
  message: undefined,
  selectedShapeIndex: undefined,
};

const { getState, setState } = useCADStore;

let isRebuilding = false;
let isRebuildNeeded = false;

useCADStore.subscribe((state, previousState) => {
  if (
    state.draft !== previousState.draft ||
    state.history !== previousState.history
  ) {
    void rebuild();
  }
  if (
    state.history !== previousState.history ||
    state.toggledIds !== previousState.toggledIds
  ) {
    save();
  }
});

export function cancelDraft(): void {
  setState(IDLE);
}

export function confirmDraft(): void {
  const { draft, history } = getState();

  if (!draft) {
    return;
  }
  const feature = draft.present;
  const isEmpty =
    (feature.type === 'sketch' && feature.shapes.length === 0) ||
    ('edges' in feature && feature.edges.length === 0);

  if (isEmpty) {
    cancelDraft();
    return;
  }
  setState({
    ...IDLE,
    history: commit(history, applyDraft(history.present, feature)),
    selectedFeatureId: feature.id,
    selection: [],
  });
}

export function deleteFeature(featureId: string): void {
  const { history } = getState();

  setState({
    history: commit(
      history,
      history.present.filter(({ id }) => id !== featureId),
    ),
    selectedFeatureId: undefined,
    selection: [],
  });
}

/** Deletes the selected feature, or the selected shape of the edited sketch. */
export function deleteSelected(): void {
  const { draft, selectedFeatureId } = getState();

  if (draft) {
    deleteShape();
  } else if (selectedFeatureId !== undefined) {
    deleteFeature(selectedFeatureId);
  }
}

export function deleteShape(): void {
  const { draft, selectedShapeIndex } = getState();

  if (draft?.present.type === 'sketch' && selectedShapeIndex !== undefined) {
    updateSketchShapes(draft.present.shapes.toSpliced(selectedShapeIndex, 1));
  }
}

export function editFeature(featureId: string): void {
  const feature = getState().history.present.find(({ id }) => id === featureId);

  // There is nothing to change in an imported file
  if (feature && feature.type !== 'import') {
    startDraft(feature);
  }
}

/** Leaves what is in progress, one step at a time. */
export function escape(): void {
  const { draft, isPickingPlane, selectedShapeIndex, sketchTool } = getState();

  if (draft?.present.type === 'sketch') {
    if (sketchTool !== 'select' || selectedShapeIndex !== undefined) {
      selectSketchTool('select');
    } else if (draft.past.length === 0) {
      cancelDraft();
    }
  } else if (draft || isPickingPlane) {
    cancelDraft();
  } else {
    setState({
      message: undefined,
      selectedFeatureId: undefined,
      selection: [],
    });
  }
}

export async function exportDocument(format: FileFormat): Promise<void> {
  const { history, model, toggledIds } = getState();
  const features = history.present;
  const bodies = (model?.bodies ?? []).filter(({ id }) =>
    isVisible(features, toggledIds, id),
  );

  if (bodies.length === 0) {
    setState({ message: 'There is no visible body to export.' });
    return;
  }
  try {
    const url = URL.createObjectURL(
      await kernelClient.exportFile(
        format,
        Object.fromEntries(
          bodies.map(({ id }) => [id, getBodyName(features, id)]),
        ),
      ),
    );
    download(`part.${format}`, url);
    URL.revokeObjectURL(url);
  } catch (error) {
    showError(error);
  }
}

export function importDocument(file: File): void {
  const format = /\.(?:step|stp)$/i.test(file.name) ? 'step' : 'stl';
  const reader = new FileReader();

  reader.addEventListener('load', () => {
    const { history } = getState();
    const id = createGUID();

    setState({
      history: commit(history, [
        ...history.present,
        {
          data: reader.result as string,
          format,
          id,
          name: file.name,
          type: 'import',
        },
      ]),
      selectedFeatureId: id,
    });
  });
  reader.addEventListener('error', () => showError(reader.error));
  reader.readAsDataURL(file);
}

/** Undoing goes back to the previous document. */
export function openDocument(features: Feature[]): void {
  setState({
    ...IDLE,
    history: commit(getState().history, features),
    selectedFeatureId: undefined,
    selection: [],
  });
}

export async function rebuild(): Promise<void> {
  isRebuildNeeded = true;

  if (isRebuilding) {
    return;
  }
  isRebuilding = true;
  setState({ isBusy: true });

  // The changes made during a rebuild are all handled by the next one
  while (isRebuildNeeded) {
    isRebuildNeeded = false;
    const feature = getState().draft?.present;

    try {
      setState({
        model: await kernelClient.rebuild(
          getTimeline(),
          feature && 'edges' in feature ? feature.id : undefined,
        ),
      });
    } catch (error) {
      showError(error);
    }
  }
  isRebuilding = false;
  setState({ isBusy: false });
}

export function redoLast(): void {
  moveInHistory(redo);
}

export function selectItem(
  item: Selection | undefined,
  isAdding: boolean,
): void {
  const { draft, model, selection } = getState();
  const feature = draft?.present;

  if (item && feature && 'edges' in feature) {
    const ref = createEdgeRef(item, model?.pickableBodies ?? []);

    if (ref) {
      const isSame = ({ bodyId, index }: EdgeRef) =>
        bodyId === ref.bodyId && index === ref.index;

      updateDraft({
        ...feature,
        edges: feature.edges.some(isSame)
          ? feature.edges.filter((edge) => !isSame(edge))
          : [...feature.edges, ref],
      });
    }
    return;
  }

  if (item && feature?.type === 'move') {
    updateDraft({ ...feature, bodyId: item.bodyId });
    return;
  }

  const key = JSON.stringify(item);
  const others = selection.filter((other) => JSON.stringify(other) !== key);

  setState({
    selectedFeatureId: undefined,
    selection: [
      ...(isAdding ? others : []),
      ...(item && (!isAdding || others.length === selection.length)
        ? [item]
        : []),
    ],
  });
}

export function selectSketchTool(sketchTool: SketchTool): void {
  setState({ selectedShapeIndex: undefined, sketchTool });
}

export function startFeature(type: Exclude<FeatureType, 'import'>): void {
  const { history, model, selection } = getState();

  if (type === 'sketch') {
    const face = selection.find(({ kind }) => kind === 'face');

    setState({ ...IDLE, isPickingPlane: true });

    if (face) {
      startSketch(face);
    }
    return;
  }
  try {
    startDraft(
      createFeature(type, {
        bodies: model?.bodies ?? [],
        features: history.present,
        selection,
      }),
    );
  } catch (error) {
    showError(error);
  }
}

/** Does nothing if the selected item is not planar. */
export function startSketch(support: BasePlane | Selection): void {
  const { history, model } = getState();
  const plane =
    typeof support === 'string'
      ? support
      : createFaceRef(support, model?.bodies ?? []);

  if (plane) {
    startDraft({
      id: createGUID(),
      name: getFeatureName('sketch', history.present),
      offset: 0,
      plane,
      shapes: [],
      type: 'sketch',
    });
    setState({ sketchTool: 'rectangle' });
  }
}

export function toggleSuppressed(featureId: string): void {
  const { history } = getState();

  setState({
    history: commit(
      history,
      history.present.map((feature) =>
        feature.id === featureId
          ? { ...feature, suppressed: !feature.suppressed }
          : feature,
      ),
    ),
    selection: [],
  });
}

export function toggleVisibility(id: string): void {
  const { toggledIds } = getState();

  setState({
    selection: [],
    toggledIds: toggledIds.includes(id)
      ? toggledIds.filter((toggledId) => toggledId !== id)
      : [...toggledIds, id],
  });
}

export function undoLast(): void {
  moveInHistory(undo);
}

export function updateDraft(feature: Feature): void {
  const { draft } = getState();

  if (draft) {
    setState({ draft: commit(draft, feature) });
  }
}

export function updateSketchShapes(
  shapes: SketchShape[],
  selectedShapeIndex?: number,
): void {
  const sketch = getState().draft?.present;

  if (sketch?.type === 'sketch') {
    updateDraft({ ...sketch, shapes });
    setState({ selectedShapeIndex });
  }
}

/** Later features are left out while a sketch is edited, as they may hide it. */
function getTimeline(): Feature[] {
  const { draft, history } = getState();
  const feature = draft?.present;
  const features = applyDraft(history.present, feature);

  return feature?.type === 'sketch'
    ? features.slice(0, features.indexOf(feature) + 1)
    : features;
}

function moveInHistory(move: <T>(history: History<T>) => History<T>): void {
  const { draft, history } = getState();

  setState(
    draft
      ? { draft: move(draft), selectedShapeIndex: undefined }
      : { history: move(history), selection: [] },
  );
}

function save(): void {
  const { history, toggledIds } = getState();

  try {
    saveDocument({ features: history.present, toggledIds });
  } catch {
    setState({
      message:
        'This document is too large to be saved in the browser. Export it to keep it.',
    });
  }
}

function showError(error: unknown): void {
  setState({ message: error instanceof Error ? error.message : String(error) });
}

function startDraft(feature: Feature): void {
  setState({
    ...IDLE,
    draft: createHistory(feature),
    selection: [],
    sketchTool: 'select',
  });
}
