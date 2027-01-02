import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';
import {
  commit,
  createHistory,
  type History,
  redo,
  undo,
} from '@/apps/shared/utils/history';
import { pickFile } from '@/apps/shared/utils/pickFile';
import { pickFiles } from '@/apps/shared/utils/pickFiles';
import { createGUID } from '@/platform/utils/createGUID';
import { download } from '@/platform/utils/download';

import { kernelClient, stopKernel } from '../kernel/kernelClient';
import {
  type BasePlane,
  type BodyGroup,
  type BodyLook,
  type EdgeRef,
  type FaceRef,
  type Feature,
  type FeatureOf,
  type FileFormat,
  type PartCredit,
  type Point2,
  type SketchConstraint,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../types/Feature';
import { type MeasuredItem } from '../types/Measure';
import { type Body, type Model } from '../types/Model';
import { type Sample } from '../types/Project';
import { type Selection } from '../types/Selection';
import {
  getBodyGroups,
  getFollowers,
  getGroupBodyIds,
  groupBodies,
} from '../utils/bodyGroups';
import { createCut } from '../utils/cutAxis';
import { getMissingPart } from '../utils/extrusion';
import { isPartName } from '../utils/fasteners';
import {
  applyDraft,
  getBodyLook,
  getBodyName,
  getChosenLook,
  getCreatorId,
  haveSameImport,
  haveSameShapes,
  isEditable,
  isVisible,
  nameScrews,
  toggleFace,
  toggleProfile,
  usesSketch,
} from '../utils/features';
import { replaceSketch } from '../utils/moveProfiles';
import { findLowestFace, getPrintDirection } from '../utils/printFaces';
import { getSampleDocument, getSampleModel } from '../utils/projectClient';
import { getProjectionKey } from '../utils/projectEdge';
import { roundCorner } from '../utils/roundCorner';
import {
  parseDocument,
  PROJECT_EXTENSION,
  type SavedDocument,
  saveDocument,
  serialiseDocument,
} from '../utils/savedDocument';
import { toggleScrewHole } from '../utils/screwPlan/planScrews';
import {
  canConstrain,
  type ConstraintType,
  createConstraints,
  removeShapes,
  removeUnusedSources,
} from '../utils/sketchConstraints';
import {
  getShapes,
  isOwnAxis,
  isSameEntity,
  isUsed,
} from '../utils/sketchEntities';
import { doFilletsFit } from '../utils/sketchFillets';
import { isFillet } from '../utils/sketchSizes';
import { isIndependent, solveSketch } from '../utils/sketchSolver';
import { placeThread } from '../utils/threads';
import {
  createEdgeRefs,
  createFaceRef,
  createSeatRef,
} from '../utils/topologyRefs';
import { readPixels } from '../utils/tracePicture/readPixels';
import { tracePicture } from '../utils/tracePicture/tracePicture';
import { trimSketch } from '../utils/trimSketch';
import {
  addSeat,
  createFeature,
  findFace,
  getFeatureName,
  getNextName,
  type StartableType,
} from './createFeature';
import {
  followDocument,
  getDocumentLink,
  startDocument,
} from './documentLinks';
import { getPrintedBody } from './getPrintedBody';
import { getSelectedBodyIds } from './getSelectedBodyIds';
import { getVisibleBodies } from './getVisibleBodies';
import { inferConstraints } from './inferConstraints';
import { EMPTY_MODEL, isImporting, isLoading } from './isLoading';
import { isUsingTool } from './isUsingTool';
import { firstSampleModel } from './loadFirstSample';
import { pickPart } from './pickPart';
import { type Section, type SketchTool, useCADStore } from './useCADStore';
import { followDownload, useProgressStore } from './useProgressStore';

const NOTHING_SELECTED = {
  editedSize: undefined,
  selectedConstraintIndex: undefined,
  selectedEntities: [],
};

const FILE_EXTENSION = /\.(3mf|stl|step|stp)$/i;
export const IMPORT_EXTENSIONS = '.3mf,.step,.stl,.stp';
const MAX_FILE_NAME_LENGTH = 100;

/** State without any current operation. */
const IDLE = {
  ...NOTHING_SELECTED,
  draft: undefined,
  isPickingColor: false,
  isPickingPlane: false,
  isSectionOpen: false,
  measurement: undefined,
  message: undefined,
  notice: undefined,
  paintedBodyId: undefined,
  printCheck: undefined,
  printedBodyId: undefined,
  selectedHoleIndex: undefined,
};

const { getState, setState } = useCADStore;

let isRebuilding = false;
let isRebuildNeeded = false;
/** What was last serialised, and what it was made from. */
let serialised: { json: string; sources: unknown[] } = {
  json: '',
  sources: [],
};

useCADStore.subscribe((state, previousState) => {
  // First, as the title of the window depends on it
  followDocument(state.history.present, previousState.history.present);

  const isOtherDocument =
    getDocumentLink(state.history.present) !==
    getDocumentLink(previousState.history.present);

  // The features of a document say nothing about how the bodies of another one look
  if (isOtherDocument && state.model) {
    setState({ model: EMPTY_MODEL });

    // The kernel is loaded, and would first finish the previous document
    if (isRebuilding) {
      stopKernel();
    }
  }
  if (
    isOtherDocument ||
    state.draft !== previousState.draft ||
    // Even a new name would be lost
    (state.isCleaningUp && state.history !== previousState.history) ||
    !haveSameShapes(state.history.present, previousState.history.present)
  ) {
    void rebuild();
  }
  const hasDocumentChanged =
    state.history !== previousState.history ||
    state.toggledIds !== previousState.toggledIds;

  if (state.notice && hasDocumentChanged && previousState.notice) {
    setState({ notice: undefined });
  }
  if (
    hasDocumentChanged ||
    getEditedSketch(state) !== getEditedSketch(previousState)
  ) {
    void saveInBrowser();
  }
  // What was measured may have changed
  if (hasDocumentChanged && state.measurement) {
    setState({ measurement: { items: [] } });
  }
});

useProgressStore.subscribe(({ preview }, previousState) => {
  if (preview && preview !== previousState.preview && isLoading(getState())) {
    setState({ model: preview });
  }
});

if (firstSampleModel) {
  void showModel(firstSampleModel);
}

/** Applies a constraint to what is selected in the edited sketch, or waits for the rest of it. */
export function addConstraint(type: ConstraintType): void {
  const { draft, selectedEntities, sketchTool } = getState();
  const sketch = draft?.present;

  if (sketch?.type !== 'sketch') {
    return;
  }
  const { shapes } = sketch;
  const constraints = createConstraints(type, selectedEntities, shapes);

  if (constraints.length === 0) {
    // Nothing adds up with a whole shape
    const parts = selectedEntities.filter(({ kind }) => kind !== 'shape');

    setState({
      ...NOTHING_SELECTED,
      message: undefined,
      selectedEntities: canConstrain(type, parts, shapes) ? parts : [],
      sketchTool: type,
    });
    return;
  }
  try {
    updateSketch(
      constraints.reduce(
        (result, constraint) => addToSketch(result, constraint),
        sketch,
      ),
    );
  } catch (error) {
    if (sketchTool === type) {
      selectNothing();
    }
    showError(error);
  }
}

/** Rounds a corner, or the one of two lines, then opens its radius. */
export function addFillet(
  entities: SketchEntity[],
  labelDistance: number,
): void {
  const sketch = getState().draft?.present;

  if (sketch?.type !== 'sketch') {
    return;
  }
  try {
    const { index, sketch: newSketch } = roundCorner(
      sketch,
      entities,
      labelDistance,
    );

    if (newSketch !== sketch) {
      updateSketch(newSketch);
    }
    selectConstraint(index);
    // Only its radius is open, so that a single Escape leaves the tool afterwards
    setState({ selectedConstraintIndex: undefined });
  } catch (error) {
    selectNothing();
    showError(error);
  }
}

/**
 * Draws edges of the bodies, which then bound what is filled. The ones that are
 * already there, to be measured from, become drawn.
 */
export function addProjections(projections: SketchShape[]): void {
  const sketch = getState().draft?.present;

  if (sketch?.type !== 'sketch') {
    return;
  }
  const keys = projections.map(getProjectionKey);
  const isProjected = (shape: SketchShape) =>
    shape.source !== undefined && keys.includes(getProjectionKey(shape));
  const existingKeys = sketch.shapes.filter(isProjected).map(getProjectionKey);
  const newShapes = projections.filter(
    (_, index) =>
      !existingKeys.includes(keys[index]) &&
      keys.indexOf(keys[index]) === index,
  );

  if (
    newShapes.length > 0 ||
    sketch.shapes.some((shape) => isProjected(shape) && !shape.isDrawn)
  ) {
    updateSketch({
      shapes: [
        ...sketch.shapes.map((shape) =>
          isProjected(shape) ? { ...shape, isDrawn: true } : shape,
        ),
        ...newShapes.map((shape) => ({ ...shape, isDrawn: true })),
      ],
    });
  }
}

/**
 * The points are the ones that were clicked to draw the shape, and the edges are
 * the ones of bodies that it was drawn from.
 */
export function addShape(
  shape: SketchShape,
  clicks: Point2[],
  edges: SketchShape[] = [],
): void {
  const sketch = getState().draft?.present;

  if (sketch?.type !== 'sketch') {
    return;
  }
  const { constraints = [] } = sketch;
  const shapes = [...sketch.shapes, ...edges, shape];

  updateSketch({
    constraints: [
      ...constraints,
      ...inferConstraints(shapes, constraints, clicks),
    ],
    shapes,
  });
}

/** Undoing brings a sketch back. */
export function cancelDraft(): void {
  const { history } = getState();
  const feature = getFinishedDraft();

  setState({
    ...IDLE,
    ...(feature?.type === 'sketch' && {
      history: commit(
        commit(history, applyDraft(history.present, feature)),
        history.present,
      ),
    }),
  });
}

/**
 * Merges the features that do the same thing and removes the ones that change
 * nothing. Any change of the document in the meantime stops it.
 */
export async function cleanUp(): Promise<void> {
  const { history, isBusy } = getState();
  const features = history.present;

  if (isBusy) {
    return;
  }
  setState({
    isBusy: true,
    isCleaningUp: true,
    message: undefined,
    notice: undefined,
  });

  try {
    const cleanedFeatures = await kernelClient.cleanUp(features);
    const stepCount = cleanedFeatures.length;
    setState({ isBusy: false, isCleaningUp: false });

    if (stepCount < features.length) {
      setState({
        history: commit(history, cleanedFeatures),
        notice: `From ${features.length} to ${stepCount} steps, with the same bodies.`,
        selectedFeatureId: undefined,
        selection: [],
      });
    } else {
      setState({ notice: 'There is nothing to clean up.' });
    }
  } catch (error) {
    // Unless the document has changed, which already starts it again
    if (getState().isCleaningUp) {
      setState({ isCleaningUp: false });
      showError(error);
      void rebuild();
    }
  }
}

export function confirmDraft(): void {
  const { draft, history } = getState();
  const feature = getFinishedDraft();

  if (!draft) {
    // A look or a side to print on is already changed: only its panel is left to close
    setState({ paintedBodyId: undefined, printedBodyId: undefined });
    return;
  }
  if (!feature) {
    setState(IDLE);
    return;
  }
  if (
    (feature.type === 'deleteBody' && feature.bodyIds.length === 0) ||
    ('holes' in feature && feature.holes.length === 0)
  ) {
    setState(IDLE);
    deleteFeature(feature.id);
    return;
  }
  setState({
    ...IDLE,
    history: commit(history, applyDraft(history.present, feature)),
    selectedFeatureId: feature.id,
    selection: [],
  });
}

/** Adds a step that deletes them, as other steps may use them, or deletes the file they are the only bodies of. */
export function deleteBodies(bodyIds: string[]): void {
  const { history, model } = getState();
  const bodies = model?.bodies ?? [];
  const otherBodies = bodies.filter(({ id }) => !bodyIds.includes(id));
  const importIds = bodyIds
    .filter((id) => haveSameImport(history.present, id, id))
    .map(getCreatorId)
    .filter((importId) =>
      otherBodies.every(({ id }) => getCreatorId(id) !== importId),
    );
  const stepIds = bodyIds.filter((id) => !importIds.includes(getCreatorId(id)));
  const features = removeFeatures(history.present, importIds);
  const last = features.at(-1);

  if (stepIds.length > 0 && last?.type === 'deleteBody' && !last.suppressed) {
    features[features.length - 1] = {
      ...last,
      bodyIds: [...last.bodyIds, ...stepIds],
    };
  } else if (stepIds.length > 0) {
    features.push({
      bodyIds: stepIds,
      id: createGUID(),
      name: getFeatureName('deleteBody', features),
      type: 'deleteBody',
    });
  }

  setState({
    history: commit(history, keepColors(features, bodies, otherBodies)),
    paintedBodyId: undefined,
    selectedFeatureId: undefined,
    selection: [],
  });
}

export function deleteFeature(featureId: string): void {
  const { history } = getState();

  setState({
    history: commit(history, removeFeatures(history.present, [featureId])),
    selectedFeatureId: undefined,
    selection: [],
  });
}

/** Deletes the selected feature or bodies, or what is selected in the edited sketch or holes. */
export function deleteSelected(): void {
  const {
    draft,
    selectedConstraintIndex,
    selectedEntities,
    selectedFeatureId,
    selectedHoleIndex,
    selection,
  } = getState();
  const feature = draft?.present;

  if (feature?.type === 'hole') {
    if (selectedHoleIndex !== undefined) {
      setState({ editedSize: undefined, selectedHoleIndex: undefined });
      updateDraft({
        ...feature,
        holes: feature.holes.toSpliced(selectedHoleIndex, 1),
      });
    }
  } else if (feature?.type === 'sketch') {
    if (selectedConstraintIndex !== undefined) {
      updateSketch({
        constraints: feature.constraints?.toSpliced(selectedConstraintIndex, 1),
      });
    } else {
      const indexes = feature.shapes.flatMap((_, index) =>
        selectedEntities.some(({ shape }) => shape === index) ? [index] : [],
      );

      if (indexes.length > 0) {
        updateSketch(removeShapes(feature, indexes));
      }
    }
  } else if (!feature && selectedFeatureId !== undefined) {
    deleteFeature(selectedFeatureId);
  } else if (!feature) {
    const bodyIds = selection.flatMap((item) =>
      item.kind === 'body' || item.kind === 'face' ? [item.bodyId] : [],
    );

    if (bodyIds.length > 0) {
      deleteBodies([...new Set(bodyIds)]);
    }
  }
}

export function editFeature(featureId: string): void {
  confirmDraft();
  const feature = getState().history.present.find(({ id }) => id === featureId);

  if (feature && isEditable(feature)) {
    startDraft(feature);
  }
}

/** Leaves what is in progress, one step at a time. */
export function escape(): void {
  const {
    draft,
    editedSize,
    history,
    isCleaningUp,
    isPickingColor,
    measurement,
    selectedConstraintIndex,
    selectedEntities,
    sketchTool,
  } = getState();

  if (isCleaningUp) {
    void rebuild();
  } else if (editedSize) {
    setState({ editedSize: undefined });
  } else if (draft?.present.type === 'sketch') {
    if (selectedConstraintIndex !== undefined || selectedEntities.length > 0) {
      selectNothing();
    } else if (sketchTool !== 'select') {
      selectSketchTool('select');
    } else if (draft.past.length === 0) {
      cancelDraft();
    }
  } else if (measurement && measurement.items.length > 0) {
    void measureItems([]);
  } else if (isPickingColor) {
    togglePickingColor();
  } else if (isUsingTool(getState())) {
    cancelDraft();
  } else if (isImporting(getState())) {
    const message = 'The import is stopped.';

    if (history.past.length > 0) {
      undoLast();
      stopKernel(message);
    } else {
      openDocument([]);
      setState({ message });
    }
  } else {
    setState({
      message: undefined,
      notice: undefined,
      selectedFeatureId: undefined,
      selection: [],
    });
  }
}

/**
 * Exports the visible bodies together, or the given ones. The file is named after
 * them by default. They lie on their chosen sides in the files to print.
 */
export async function exportDocument(
  format: FileFormat,
  { bodyIds, name }: { bodyIds?: string[]; name?: string } = {},
): Promise<void> {
  const { history, model, toggledIds } = getState();
  const features = history.present;
  const bodies = (model?.bodies ?? [])
    .map((body, index) => ({
      ...getBodyLook(features, body.id, index),
      down: getPrintDirection(features, body),
      id: body.id,
      name: getBodyName(features, body.id),
    }))
    .filter(({ id }) =>
      bodyIds ? bodyIds.includes(id) : isVisible(features, toggledIds, id),
    );

  if (bodies.length === 0) {
    setState({ message: 'There is no visible body to export.' });
    return;
  }
  setState({ isBusy: true });

  try {
    const { file, warning } = await kernelClient.exportFile(format, bodies);
    download(`${name ?? getFileName(bodies)}.${format}`, file);

    if (warning) {
      setState({ message: warning });
    }
  } catch (error) {
    showError(error);
  }
  setState({ isBusy: isRebuilding });
}

/** Saves everything, unlike the other formats that only know the shapes. */
export function exportProject(projectName?: string): void {
  confirmDraft();
  const { history, model } = getState();
  const names = (model?.bodies ?? []).map(({ id }) => ({
    name: getBodyName(history.present, id),
  }));

  download(
    `${projectName ?? (getFileName(names) || 'Project')}${PROJECT_EXTENSION}`,
    new Blob([serialiseCurrentDocument()]),
  );
  getDocumentLink(history.present).savedFeatures = history.present;
}

/** Of what is selected, unless a group is selected with it: the rest joins this group. */
export function groupSelected(): void {
  const { history, selection } = getState();
  const groups = getBodyGroups(history.present, getBodyIds());
  const names = [...groups.values()].flat().map(({ name }) => name);
  const newGroup = { id: createGUID(), name: getNextName('Group', names) };
  const result = groupBodies(groups, getSelectedBodyIds(selection), newGroup);

  if (result) {
    setState({
      newGroupId: result.group === newGroup ? newGroup.id : undefined,
    });
    setGroups(result.groups);
  }
}

/** Adds the content of a file to the document. A picture is traced in the edited sketch. */
export async function importFile(file: File, part?: PartCredit): Promise<void> {
  if (file.type.startsWith('image/')) {
    await startPicture(file);
    return;
  }
  try {
    const feature = { ...(await readImport(file)), ...(part && { part }) };

    setState(({ history }) => ({
      history: commit(history, [...history.present, feature]),
      selectedFeatureId: feature.id,
    }));
  } catch (error) {
    showError(error);
  }
}

/** Asks for files, that are added to the document. */
export async function insertFiles(): Promise<void> {
  for (const file of await pickFiles(IMPORT_EXTENSIONS)) {
    await importFile(file);
  }
}

export function isImportable({ name }: File): boolean {
  return FILE_EXTENSION.test(name);
}

export function isProject({ name }: File): boolean {
  return name.toLowerCase().endsWith(PROJECT_EXTENSION);
}

/** Chooses the side of a body that is printed on the bed. */
export function layOnFace(bodyId: string, index: number): void {
  const bodies = getState().model?.bodies ?? [];
  const body = bodies.find(({ id }) => id === bodyId);
  const normal = body?.faces.at(index)?.normal;
  const lowestIndex = body && normal && findLowestFace(body, normal);

  if (lowestIndex === undefined) {
    setState({
      message: 'It cannot lie on this face: another part of it is lower.',
    });
    return;
  }
  setState({ message: undefined });
  setPrintFace(
    bodyId,
    createFaceRef({ bodyId, index: lowestIndex, kind: 'face' }, bodies),
  );
}

/** Undoing never goes back to the previous document. */
export function openDocument(
  features: Feature[],
  toggledIds: string[] = [],
  projectId?: string,
): void {
  startDocument(features, projectId);
  setState({
    ...IDLE,
    history: createHistory(features),
    section: undefined,
    selectedFeatureId: undefined,
    selection: [],
    toggledIds,
  });
}

/** Replaces the document by the content of a file, alone. */
export async function openFile(file: File): Promise<void> {
  try {
    if (!isProject(file)) {
      openDocument([await readImport(file)]);
      return;
    }
    const project = parseProject(await file.text());

    if (!project) {
      throw new Error(`${file.name} is not a project of this app.`);
    }
    openDocument(project.features, project.toggledIds);
  } catch (error) {
    showError(error);
  }
}

/** Opens what the server has kept. */
export function openJSON(json: string, projectId?: string): void {
  const document = parseDocument(json);

  if (!document) {
    throw new Error('This project cannot be read.');
  }
  openDocument(document.features, document.toggledIds, projectId);
}

export async function openSample(sample: Sample): Promise<void> {
  try {
    const model = getSampleModel(sample);
    openJSON(await followDownload(sample.name, getSampleDocument(sample)));
    void showModel(model);
  } catch (error) {
    showError(error);
  }
}

/** Asks for a project, or for a file to open as a new one. */
export function pickDocument(): Promise<File | undefined> {
  return pickFile(`${PROJECT_EXTENSION},${IMPORT_EXTENSIONS}`);
}

/** Asks for a picture, whose outlines can then be placed in the edited sketch. */
export async function pickPicture(): Promise<void> {
  const file = await pickFile('image/*');

  if (file) {
    await startPicture(file);
  }
}

/** Shows the edited sketch with this value for the size being typed. */
export function previewSizeValue(value: number): void {
  const { draft, editedSize } = getState();
  const sketch = draft?.present;

  if (sketch?.type !== 'sketch' || !editedSize) {
    return;
  }
  const { index } = editedSize;
  const size = { ...editedSize.size, value };

  try {
    setState({
      editedSize: { index, preview: replaceSize(sketch, index, size), size },
    });
  } catch {
    // The last value that suits stays shown
  }
}

export async function rebuild(): Promise<void> {
  isRebuildNeeded = true;

  if (isRebuilding) {
    return;
  }
  if (getState().isCleaningUp) {
    setState({ isCleaningUp: false });
    stopKernel();
  }
  isRebuilding = true;
  setState({ isBusy: true });

  // The changes made during a rebuild are all handled by the next one
  while (isRebuildNeeded) {
    isRebuildNeeded = false;
    const isStillOpen = watchDocument();

    try {
      const model = await kernelClient.rebuild(
        getTimeline(),
        getState().draft?.present.id,
      );

      if (isStillOpen()) {
        setState({ model });
        followBodies();
      }
    } catch (error) {
      if (isStillOpen()) {
        showError(error);
      }
    }
  }
  isRebuilding = false;
  setState({ isBusy: false });
}

export function redoLast(): void {
  moveInHistory(redo);
}

/** Without a name, it keeps the one it has. The group of a file is named after its import. */
export function renameGroup(id: string, name?: string): void {
  setState({ newGroupId: undefined });

  if (name === undefined) {
    return;
  }
  if (getState().history.present.some((feature) => feature.id === id)) {
    changeCreator(id, (feature) => ({ ...feature, name }));
  } else {
    changeGroup(id, (groups) =>
      groups.map((group) => (group.id === id ? { ...group, name } : group)),
    );
  }
}

/** Renames a sketch or a body. */
export function renameItem(id: string, name: string): void {
  changeCreator(id, (feature) =>
    feature.type === 'sketch'
      ? { ...feature, name }
      : { ...feature, bodyNames: { ...feature.bodyNames, [id]: name } },
  );
}

/** The document comes back when the page is opened again. */
export async function saveInBrowser(): Promise<void> {
  const state = getState();

  try {
    await saveDocument({
      draft: getEditedSketch(state),
      features: state.history.present,
      toggledIds: state.toggledIds,
    });
  } catch {
    setState({
      message:
        'This document is too large to be saved in the browser. Export it to keep it.',
    });
  }
}

/** Selects them with the other ones, or leaves them out when they all were. */
export function selectBodies(bodyIds: string[]): void {
  const { selection } = getState();
  const others = selection.filter(
    (item) => item.kind !== 'body' || !bodyIds.includes(item.bodyId),
  );
  const isSelected = selection.length - others.length === bodyIds.length;

  setState({
    selectedFeatureId: undefined,
    selection: [
      ...others,
      ...(isSelected
        ? []
        : bodyIds.map((bodyId) => ({ bodyId, kind: 'body' as const }))),
    ],
  });
}

/** Also opens its value when it is a size, unless told not to. */
export function selectConstraint(index: number, isOpening = true): void {
  const { draft } = getState();
  const constraint =
    draft?.present.type === 'sketch'
      ? draft.present.constraints?.at(index)
      : undefined;

  setState({
    ...NOTHING_SELECTED,
    editedSize:
      isOpening && constraint?.type === 'size'
        ? { index, size: constraint }
        : undefined,
    selectedConstraintIndex: index,
  });
}

/** The entities add up so that a constraint or a size can apply to several ones. */
export function selectEntity(entity: SketchEntity): void {
  const parts = getState().selectedEntities.filter(
    ({ kind }) => kind !== 'shape',
  );
  const others = parts.filter((other) => !isSameEntity(other, entity));
  let selectedEntities = [...others, entity];

  if (entity.kind === 'shape') {
    selectedEntities = [entity];
  } else if (others.length < parts.length) {
    selectedEntities = others;
  }
  setState({ ...NOTHING_SELECTED, selectedEntities });
}

export function selectItem(
  item: MeasuredItem | Selection | undefined,
  isAdding: boolean,
): void {
  const {
    draft,
    history,
    isPickingColor,
    isSectionOpen,
    measurement,
    model,
    paintedBodyId,
    printedBodyId,
    selection,
    toggledIds,
  } = getState();
  const feature = draft?.present;

  if (printedBodyId !== undefined) {
    if (item?.kind === 'face') {
      layOnFace(item.bodyId, item.index);
    } else if (item && 'bodyId' in item) {
      setState({ message: undefined, printedBodyId: item.bodyId });
    }
    return;
  }

  if (paintedBodyId !== undefined) {
    if (item && 'bodyId' in item) {
      if (isPickingColor) {
        copyColor(item.bodyId, paintedBodyId);
      } else {
        setState({ paintedBodyId: item.bodyId });
      }
    }
    return;
  }

  if (
    item &&
    item.kind !== 'profile' &&
    (feature?.type === 'extrude' || feature?.type === 'revolve')
  ) {
    const bodies = model?.pickableBodies ?? [];
    const change = pickPart(feature, item, bodies, isAdding);

    if (change) {
      updateDraft(change);
    }
    return;
  }

  if (measurement || item?.kind === 'point') {
    if (item?.kind !== 'profile') {
      measureItem(item);
    }
    return;
  }

  if (item?.kind === 'profile' && feature && 'sketchId' in feature) {
    const canAdd = isAdding && getMissingPart(feature) !== 'profile';

    if (canAdd || usesSketch(feature, item.sketchId)) {
      updateDraft(toggleProfile(feature, item, history.present));
    } else {
      setSketch(item.sketchId, [item.index]);
    }
    return;
  }

  if (item && item.kind !== 'profile' && feature && 'edges' in feature) {
    const ref = createEdgeRefs([item], model?.pickableBodies ?? []).at(0);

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

  if (item && feature && 'faces' in feature) {
    const ref =
      item.kind === 'face'
        ? createSeatRef(item, model?.pickableBodies ?? [])
        : undefined;

    if (ref) {
      updateDraft(toggleFace(feature, ref));
    }
    return;
  }

  if (item && item.kind !== 'profile' && feature?.type === 'combine') {
    const { targetId, toolId } = feature;

    if (targetId === '' || toolId !== '') {
      updateDraft({ ...feature, targetId: item.bodyId, toolId: '' });
    } else if (item.bodyId !== targetId) {
      updateDraft({ ...feature, toolId: item.bodyId });
    }
    return;
  }

  if (item && feature?.type === 'assemble') {
    const seat = createSeatRef(item, model?.pickableBodies ?? []);

    if (seat) {
      updateDraft(addSeat(feature, seat, history.present, getBodyIds()));
    }
    return;
  }

  if (item && feature?.type === 'pattern') {
    const axis = createSeatRef(item, model?.pickableBodies ?? []);

    if (axis) {
      updateDraft({ ...feature, axis });
    }
    return;
  }

  if (item && feature?.type === 'thread') {
    const thread = placeThread(feature, item, model?.pickableBodies ?? []);

    if (thread) {
      updateDraft(thread);
    }
    return;
  }

  if (item && feature?.type === 'screw') {
    const screw = toggleScrewHole(
      feature,
      item,
      model?.pickableBodies ?? [],
      toggledIds,
      model?.screws?.screws,
    );

    if (screw) {
      updateDraft(screw);
    }
    return;
  }

  if (item && item.kind !== 'profile' && feature?.type === 'lid') {
    const bodies = model?.pickableBodies ?? [];
    const { bodyId } = item;
    // Another body is cut in the same direction
    const face =
      bodyId === feature.bodyId ? createFaceRef(item, bodies) : undefined;

    updateDraft({
      ...feature,
      ...createCut({ bodyId, plane: face ?? feature.plane }, bodies, feature),
    });
    return;
  }

  if (item && feature?.type === 'mirror') {
    const plane = createFaceRef(item, model?.pickableBodies ?? []);

    if (plane) {
      updateDraft({ ...feature, plane });
    }
    return;
  }

  if (item && isSectionOpen) {
    const plane = createFaceRef(item, model?.bodies ?? []);

    if (plane) {
      updateSection({ offset: 0, plane });
    }
    return;
  }

  if (
    item &&
    item.kind !== 'profile' &&
    (feature?.type === 'move' || feature?.type === 'scale')
  ) {
    const { bodyId } = item;

    updateDraft({
      ...feature,
      ...(feature.isWhole &&
        getFollowers(history.present, getBodyIds(), bodyId)),
      bodyId,
    });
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
  void selectRounding();
}

export function selectNothing(): void {
  setState(NOTHING_SELECTED);
}

/** A size can be given to what is already selected. */
export function selectSketchTool(sketchTool: SketchTool): void {
  const { selectedEntities } = getState();

  setState({
    ...NOTHING_SELECTED,
    selectedEntities: sketchTool === 'size' ? selectedEntities : [],
    sketchTool,
  });
}

/** What is being drawn or changed is a part of it, without closing its panel. */
export function serialiseCurrentDocument(): string {
  const { draft, history, toggledIds } = getState();
  const sources = [draft?.present, history.present, toggledIds];

  // Asked several times for each change, and it can be large
  if (sources.some((source, index) => source !== serialised.sources[index])) {
    serialised = {
      json: serialiseDocument({
        features: applyDraft(history.present, getFinishedDraft()),
        toggledIds,
      }),
      sources,
    };
  }
  return serialised.json;
}

/** The changes of a same movement are undone together. */
export function setBodyLook(
  bodyId: string,
  look: BodyLook,
  isMoving = false,
): void {
  setState({ isPickingColor: false });
  changeCreator(
    bodyId,
    (feature) => ({
      ...feature,
      bodyLooks: { ...feature.bodyLooks, [bodyId]: look },
    }),
    isMoving,
  );
}

/** Side that a body is printed on. Without a face, it is exported as it is. */
export function setPrintFace(bodyId: string, face?: FaceRef): void {
  changeCreator(bodyId, ({ printFaces, ...feature }) => {
    const { [bodyId]: _, ...others } = printFaces ?? {};
    const newFaces = face ? { ...others, [bodyId]: face } : others;

    return {
      ...feature,
      ...(Object.keys(newFaces).length > 0 && { printFaces: newFaces }),
    };
  });
}

/** Gives its value to the size being edited, which stays selected if it was. */
export function setSizeValue(value: number): void {
  const { draft, editedSize, selectedConstraintIndex } = getState();
  const sketch = draft?.present;

  if (sketch?.type !== 'sketch' || !editedSize) {
    return;
  }
  const { index, size } = editedSize;
  const constraint = sketch.constraints?.at(index);
  setState({ editedSize: undefined });

  if (constraint?.type === 'size' && value === constraint.value) {
    return;
  }
  try {
    updateSketch(replaceSize(sketch, index, { ...size, value }));
    setState({ selectedConstraintIndex });
  } catch (error) {
    showError(error);
  }
}

/** Changes the sketch that the edited feature is made from. */
export function setSketch(sketchId: string, profiles?: number[]): void {
  const feature = getState().draft?.present;

  if (feature && 'sketchId' in feature) {
    const { otherProfiles } = feature;

    updateDraft({
      ...feature,
      // The line belongs to the previous sketch
      ...(feature.type === 'revolve' &&
        feature.axis &&
        isOwnAxis(feature.axis) &&
        (typeof feature.axis === 'object' || sketchId === '') && {
          axis: undefined,
        }),
      // A click starts over
      otherProfiles: profiles
        ? undefined
        : otherProfiles?.filter((other) => other.sketchId !== sketchId),
      profiles,
      sketchId,
    });
  }
}

export function showError(error: unknown): void {
  setState({ message: error instanceof Error ? error.message : String(error) });
}

/** Shows the bodies of the document that was just opened, unless they are built before. */
export async function showModel(
  savedModel: Promise<Model | undefined>,
): Promise<void> {
  const isStillOpen = watchDocument();
  const model = await savedModel;

  if (model && isStillOpen() && isLoading(getState())) {
    setState({ model });
  }
}

export function startFeature(type: StartableType): void {
  const { history, model, selectedFeatureId, selection, toggledIds } =
    getState();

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
        hiddenIds: toggledIds,
        selectedFeatureId,
        selection,
      }),
    );
  } catch (error) {
    showError(error);
  }
}

/** Opens the window where a realistic picture is made. */
export function startRender(): void {
  setState(
    getVisibleBodies(getState()).length > 0
      ? { isRendering: true }
      : { message: 'There is no visible body to render.' },
  );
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

/**
 * Makes construction shapes of the selected ones, or the opposite if they all
 * are. What follows a body then only serves to be measured from.
 */
export function toggleConstruction(): void {
  const { draft, selectedEntities } = getState();
  const sketch = draft?.present;

  if (sketch?.type !== 'sketch') {
    return;
  }
  const selected = getShapes(sketch.shapes, selectedEntities);
  const construction = selected.some(isUsed);

  if (selected.length === 0) {
    setState({ message: 'Select a line or a shape of the sketch first.' });
    return;
  }
  updateSketch({
    shapes: sketch.shapes.map((shape) => {
      if (!selected.includes(shape)) {
        return shape;
      }
      return shape.source
        ? { ...shape, isDrawn: !construction }
        : { ...shape, construction };
    }),
  });
  setState({ selectedEntities });
}

/** Starts with what is selected. */
export function toggleMeasuring(): void {
  if (getState().measurement) {
    cancelDraft();
    return;
  }
  confirmDraft();
  const items = getState().selection.filter((item) => item.kind !== 'profile');

  setState({ ...IDLE, selectedFeatureId: undefined, selection: [] });
  void measureItems(items.slice(0, 2));
}

/** Opens the look of a body, or closes it. */
export function togglePainting(bodyId: string): void {
  if (getState().paintedBodyId === bodyId) {
    cancelDraft();
    return;
  }
  confirmDraft();
  setState({
    ...IDLE,
    paintedBodyId: bodyId,
    selectedFeatureId: undefined,
    // It is highlighted, which would hide the color
    selection: [],
  });
}

export function togglePickingColor(): void {
  setState(({ isPickingColor }) => ({ isPickingColor: !isPickingColor }));
}

/** Lays the selected body on the bed, on the selected face if there is one. */
export function togglePrintCheck(): void {
  const state = getState();

  if (state.printedBodyId !== undefined) {
    cancelDraft();
    return;
  }
  confirmDraft();
  const item = state.selection.find(({ kind }) => kind !== 'profile');
  const bodyId = item && 'bodyId' in item ? item.bodyId : undefined;
  const body = getPrintedBody({ ...getState(), printedBodyId: bodyId });

  if (!body) {
    setState({ message: 'There is no visible body to check.' });
    return;
  }
  setState({
    ...IDLE,
    printedBodyId: body.id,
    selectedFeatureId: undefined,
    selection: [],
  });
  if (item?.kind === 'face' && body.faces[item.index]?.normal) {
    layOnFace(body.id, item.index);
  }
}

/** The bodies stay cut once the panel is closed. */
export function toggleSection(): void {
  const { isSectionOpen, model, section, selection } = getState();

  if (isSectionOpen) {
    setState(IDLE);
    return;
  }
  confirmDraft();
  const plane = findFace(selection, model?.bodies ?? []);

  setState({
    ...IDLE,
    isSectionOpen: true,
    section:
      section && !plane
        ? section
        : { isFlipped: false, offset: 0, plane: plane ?? 'XZ' },
    selectedFeatureId: undefined,
    selection: [],
  });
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

/** Several bodies are hidden together, and shown once none of them is. */
export function toggleVisibility(ids: string[]): void {
  const { toggledIds } = getState();
  const otherIds = toggledIds.filter((id) => !ids.includes(id));

  setState({
    selection: [],
    toggledIds: ids.every((id) => toggledIds.includes(id))
      ? otherIds
      : [...otherIds, ...ids],
  });
}

/** Removes the part of an edge that is around a point, up to what crosses it. */
export function trimEdge(edge: SketchEntity, point: Point2): void {
  const sketch = getState().draft?.present;

  if (sketch?.type !== 'sketch') {
    return;
  }
  try {
    updateSketch(trimSketch(sketch, edge, point));
  } catch (error) {
    showError(error);
  }
}

export function undoLast(): void {
  moveInHistory(undo);
}

/** Its bodies go where it was. */
export function ungroup(groupId: string): void {
  changeGroup(groupId, (groups) => groups.filter(({ id }) => id !== groupId));
}

/** The changes of a same movement are undone together. */
export function updateDraft(feature: Feature, isMoving = false): void {
  const { draft } = getState();

  if (draft) {
    setState({
      draft: isMoving ? { ...draft, present: feature } : commit(draft, feature),
    });
  }
}

export function updateSection(change: Partial<Section>): void {
  setState(({ section }) => ({
    section: section && { ...section, ...change },
  }));
}

export function updateSketch(change: Partial<SketchContent>): void {
  const sketch = getState().draft?.present;

  if (sketch?.type === 'sketch') {
    updateDraft({ ...sketch, ...change });
    setState({ ...NOTHING_SELECTED, message: undefined });
  }
}

/** Throws when the sketch cannot satisfy the constraint too, or already does whatever happens. */
function addToSketch(
  sketch: FeatureOf<'sketch'>,
  constraint: SketchConstraint,
  position?: number,
): FeatureOf<'sketch'> {
  const { constraints = [] } = sketch;
  const newConstraints = constraints.toSpliced(
    position ?? constraints.length,
    0,
    constraint,
  );

  if (isFillet(constraint)) {
    if (!doFilletsFit({ constraints: newConstraints, shapes: sketch.shapes })) {
      throw new Error('This radius is too large for these lines.');
    }
    return { ...sketch, constraints: newConstraints };
  }
  const shapes = solveSketch(sketch.shapes, newConstraints);

  if (!shapes) {
    throw new Error(
      'This contradicts the other constraints and sizes, so nothing changed.',
    );
  }
  if (!isIndependent(shapes, constraints, constraint)) {
    throw new Error('The other constraints and sizes already set this.');
  }
  return { ...sketch, constraints: newConstraints, shapes };
}

/** Changes the feature that makes a body or a sketch, without computing it again. */
function changeCreator(
  id: string,
  change: (feature: Feature) => Feature,
  isMoving = false,
): void {
  const { draft, history } = getState();
  const [featureId] = id.split('/');

  if (draft?.present.id === featureId) {
    updateDraft(change(draft.present), isMoving);
    return;
  }
  const features = history.present.map((feature) =>
    feature.id === featureId ? change(feature) : feature,
  );

  setState({
    history: isMoving
      ? { ...history, present: features }
      : commit(history, features),
  });
}

/** Changes the groups that the bodies of one of them are in. */
function changeGroup(
  groupId: string,
  change: (groups: BodyGroup[]) => BodyGroup[],
): void {
  const groups = getBodyGroups(getState().history.present, getBodyIds());

  setGroups(
    new Map(
      getGroupBodyIds(groups, groupId).map((bodyId) => [
        bodyId,
        change(groups.get(bodyId)!),
      ]),
    ),
  );
}

/** Leaves the material as it is. */
function copyColor(fromId: string, toId: string): void {
  const { history, model } = getState();
  const index = model?.bodies.findIndex(({ id }) => id === fromId) ?? -1;

  if (fromId === toId || index < 0) {
    setState({ isPickingColor: false });
    return;
  }
  setBodyLook(toId, {
    ...getChosenLook(history.present, toId),
    color: getBodyLook(history.present, fromId, index).color,
  });
}

/**
 * Keeps the shapes that moved with a body, and how the bodies of a file are
 * called and look like, as a part of the change that moved or imported it.
 */
function followBodies(): void {
  const { draft, history, model } = getState();
  const { importedLabels = {}, movedSketches = {} } = model ?? {};

  if (draft || isRebuildNeeded) {
    return;
  }
  const labelledFeatures = nameScrews(
    history.present.map((feature) =>
      // The user may have changed them since
      feature.type === 'import' &&
      Object.hasOwn(importedLabels, feature.id) &&
      !feature.bodyLooks &&
      !feature.bodyNames
        ? { ...feature, ...importedLabels[feature.id] }
        : feature,
    ),
    importedLabels,
  );
  const features = labelledFeatures.reduce(
    (result, feature) =>
      feature.type === 'sketch' && Object.hasOwn(movedSketches, feature.id)
        ? replaceSketch(result, {
            ...feature,
            shapes: movedSketches[feature.id],
          })
        : result,
    labelledFeatures,
  );

  if (features.some((feature, index) => feature !== history.present[index])) {
    setState({ history: { ...history, present: features } });
  }
}

function getBodyIds(): string[] {
  return (getState().model?.bodies ?? []).map(({ id }) => id);
}

function getEditedSketch({
  draft,
}: ReturnType<typeof getState>): FeatureOf<'sketch'> | undefined {
  return draft?.present.type === 'sketch' ? draft.present : undefined;
}

function getFileName(bodies: { name: string }[]): string {
  const names = bodies.map(({ name }) => name.replace(FILE_EXTENSION, ''));
  const ownNames = names.filter((name) => !isPartName(name));

  return (ownNames.length > 0 ? ownNames : names)
    .join(' + ')
    .slice(0, MAX_FILE_NAME_LENGTH);
}

/** Undefined when there is nothing worth adding to the document. */
function getFinishedDraft(): Feature | undefined {
  const { draft, history } = getState();

  if (!draft) {
    return;
  }
  const feature =
    draft.present.type === 'sketch'
      ? { ...draft.present, ...removeUnusedSources(draft.present) }
      : draft.present;
  // Nothing to undo when nothing changed, and what was undone can be done again
  const isUseless =
    history.present.includes(draft.present) ||
    (feature.type === 'sketch' && feature.shapes.length === 0) ||
    ('edges' in feature && feature.edges.length === 0) ||
    ((feature.type === 'hollow' || feature.type === 'lid') &&
      feature.bodyId === '') ||
    (feature.type === 'deleteFace' && feature.faces.length === 0) ||
    ('holes' in feature &&
      feature.holes.length === 0 &&
      !history.present.some(({ id }) => id === feature.id)) ||
    getMissingPart(feature) !== undefined ||
    (feature.type === 'combine' && !(feature.targetId && feature.toolId)) ||
    (feature.type === 'assemble' && !(feature.from && feature.to)) ||
    (feature.type === 'thread' && !feature.on);

  return isUseless ? undefined : feature;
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

/** The default color of a body comes from its place among them. */
function keepColors(
  features: Feature[],
  bodies: Body[],
  otherBodies: Body[],
): Feature[] {
  return otherBodies.reduce((result, body, index) => {
    const { id } = body;
    const { color } = getBodyLook(features, id, bodies.indexOf(body));

    return getBodyLook(features, id, index).color === color
      ? result
      : result.map((feature) =>
          feature.id === getCreatorId(id)
            ? {
                ...feature,
                bodyLooks: {
                  ...feature.bodyLooks,
                  [id]: { ...feature.bodyLooks?.[id], color },
                },
              }
            : feature,
        );
  }, features);
}

/** The second item is measured from the first one, and a third one starts over. */
function measureItem(item: MeasuredItem | undefined): void {
  const { items = [] } = getState().measurement ?? {};
  const key = JSON.stringify(item);
  const others = items.filter((other) => JSON.stringify(other) !== key);

  if (!item) {
    void measureItems([]);
  } else if (others.length < items.length) {
    void measureItems(others);
  } else {
    void measureItems(items.length < 2 ? [...items, item] : [item]);
  }
}

async function measureItems(items: MeasuredItem[]): Promise<void> {
  const measurement = { items };
  setState({ measurement });

  try {
    const result = await kernelClient.measure(items);

    // Nothing else was clicked meanwhile
    if (getState().measurement === measurement) {
      setState({ measurement: { items, result } });
    }
  } catch (error) {
    showError(error);
  }
}

function moveInHistory(move: <T>(history: History<T>) => History<T>): void {
  const { draft, history } = getState();

  setState(
    draft
      ? { ...NOTHING_SELECTED, draft: move(draft) }
      : { history: move(history), selection: [] },
  );
}

/** Undefined for any other content. */
function parseProject(content: string): SavedDocument | undefined {
  try {
    return parseDocument(content);
  } catch {
    // This is not even JSON
  }
}

/** Step that adds the content of a STEP, STL or 3MF file. */
async function readImport(file: File): Promise<FeatureOf<'import'>> {
  const [, extension] = FILE_EXTENSION.exec(file.name) ?? [];

  if (!extension) {
    throw new Error(
      'Only CAD projects, STEP, STL and 3MF files can be opened, and pictures in a sketch.',
    );
  }
  return {
    data: await blobToBase64(file),
    format: extension.toLowerCase().replace('stp', 'step') as FileFormat,
    id: createGUID(),
    name: file.name.replace(FILE_EXTENSION, '') || file.name,
    type: 'import',
  };
}

/** Also removes the steps that only delete bodies of these features. */
function removeFeatures(features: Feature[], featureIds: string[]): Feature[] {
  return features.filter(
    (feature) =>
      !featureIds.includes(feature.id) &&
      !(
        feature.type === 'deleteBody' &&
        feature.bodyIds.every((id) => featureIds.includes(getCreatorId(id)))
      ),
  );
}

/** Throws like `addToSketch`. The index is also the one of a new size. */
function replaceSize(
  sketch: FeatureOf<'sketch'>,
  index: number,
  size: SketchSize,
): FeatureOf<'sketch'> {
  return addToSketch(
    { ...sketch, constraints: sketch.constraints?.toSpliced(index, 1) },
    size,
    index,
  );
}

/** Also selects the fillet or the chamfer of the selected face or edge, to change or delete it. */
async function selectRounding(): Promise<void> {
  const { model, selection } = getState();
  const item = selection.at(0);

  if (
    selection.length !== 1 ||
    !item ||
    item.kind === 'body' ||
    item.kind === 'profile'
  ) {
    return;
  }
  const faces = model?.bodies.find(({ id }) => id === item.bodyId)?.faces;

  if (!faces) {
    return;
  }
  const { index, kind } = item;
  const selectedFeatureId = await kernelClient.findRounding(
    item.bodyId,
    faces
      .filter((face, faceIndex) =>
        kind === 'face' ? faceIndex === index : face.edges.includes(index),
      )
      .map(({ hashCode }) => hashCode),
  );

  // Nothing else was clicked meanwhile
  if (selection === getState().selection) {
    setState({ selectedFeatureId });
  }
}

function setGroups(groups: Map<string, BodyGroup[]>): void {
  const { draft, history } = getState();
  const change = (feature: Feature): Feature => {
    const ownGroups = [...groups].filter(
      ([bodyId]) => getCreatorId(bodyId) === feature.id,
    );

    return ownGroups.length > 0
      ? {
          ...feature,
          bodyGroups: {
            ...feature.bodyGroups,
            ...Object.fromEntries(ownGroups),
          },
        }
      : feature;
  };

  setState({
    draft: draft && { ...draft, present: change(draft.present) },
    history: commit(history, history.present.map(change)),
  });
}

function startDraft(feature: Feature): void {
  setState({
    ...IDLE,
    draft: createHistory(feature),
    // A single hole shows where it is at once
    selectedHoleIndex:
      feature.type === 'hole' && feature.holes.length === 1 ? 0 : undefined,
    selection: [],
    sketchTool: 'select',
  });
}

/** Traces a picture, then lets the pointer place it. */
async function startPicture(file: File): Promise<void> {
  try {
    const tracedPicture = tracePicture(await readPixels(file));

    if (getState().draft?.present.type !== 'sketch') {
      throw new Error('Start a sketch first, then add the picture to it.');
    }
    selectSketchTool('picture');
    setState({ message: undefined, tracedPicture });
  } catch (error) {
    showError(error);
  }
}

/** Gives a function that tells whether the open document is still the same. */
function watchDocument(): () => boolean {
  const getLink = () => getDocumentLink(getState().history.present);
  const link = getLink();

  return () => getLink() === link;
}
