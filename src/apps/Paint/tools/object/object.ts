import { faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons/faWandMagicSparkles';

import { MAIN_BUTTON } from '../../constants';
import {
  type Gesture,
  type ToolDescriptor,
  type ToolListenerData,
} from '../../types/ToolDescriptor';
import { actOnPress } from '../../utils/actOnPress';
import { getCanvasContext } from '../../utils/getCanvasContext';
import { getPositionInCanvas } from '../../utils/getPositionInCanvas';
import { useSelectionStore } from '../selection/useSelectionStore';
import { clearSelection } from '../selection/utils/clearSelection';
import { cutOutSelection } from '../selection/utils/deleteSelection';
import { dragSelection } from '../selection/utils/dragSelection';
import { liftDropped } from '../selection/utils/liftDropped';
import { selectMask } from '../selection/utils/selectMask';
import { toPath } from '../selection/utils/toPath';
import { createBlurLayer } from './helpers/createBlurLayer';
import { runModels } from './helpers/runModels';
import { type ModelName } from './helpers/vision/modelFiles';
import { estimateDepth, fillHole, segment } from './helpers/vision/vision';
import { type ObjectPoint, useObjectStore } from './useObjectStore';

const FINGER_RADIUS_PX = 20;
const POINT_RADIUS_PX = 8;
const WAND_MODELS: ModelName[] = ['decoder', 'encoder', 'inpainter'];

export const objectDescriptor = {
  deleteContent: (data) => void eraseSelection(data),
  description: 'Magic wand: select, move or erase an object',
  dragsSelection: true,
  icon: faWandMagicSparkles,
  name: 'object' as const,
  onDeactivate: forgetPoints,
  onPointerDown: handleObject,
} satisfies ToolDescriptor;

let segmenting = false;

/** Blurs what is not at the distance of the selection, as a camera does. */
export async function blurBackground(data: ToolListenerData): Promise<void> {
  const { getRevision, mainCanvas, snapshot } = data;
  const { height, width } = mainCanvas;
  const { selection } = useSelectionStore.getState();

  if (!selection || useObjectStore.getState().status !== 'idle') {
    return;
  }

  const revision = getRevision();
  const layer = await runModels(
    'blurring',
    ['depth'],
    () => void blurBackground(data),
    async () =>
      createBlurLayer(
        mainCanvas,
        toPath(selection),
        await estimateDepth(mainCanvas),
      ),
  );

  if (!layer || revision !== getRevision()) {
    return;
  }

  const context = getCanvasContext(mainCanvas);

  snapshot();
  context.save();
  // Leaves what is transparent as it is
  context.globalCompositeOperation = 'source-atop';
  context.imageSmoothingQuality = 'high';
  context.drawImage(layer, 0, 0, width, height);
  context.restore();
  forgetPoints();
  clearSelection();
}

export function cutOut(data: ToolListenerData): void {
  cutOutSelection(data);
  forgetPoints();
}

/** Fills the selection with what could be behind it. */
export async function eraseSelection(data: ToolListenerData): Promise<void> {
  if (await fillSelection(data, () => void eraseSelection(data))) {
    clearSelection();
  }
}

export function removePoint(point: ObjectPoint, data: ToolListenerData): void {
  const { points } = useObjectStore.getState();

  setPoints(
    points.filter((other) => other !== point),
    data,
  );
}

function addPoint(event: PointerEvent, data: ToolListenerData): void {
  const { points, tapLabel } = useObjectStore.getState();
  const point: ObjectPoint = {
    ...getPositionInCanvas(event, data.mainCanvas),
    label: event.altKey || tapLabel === 0 ? 0 : 1,
  };

  if (!event.altKey && !event.shiftKey && tapLabel === undefined) {
    setPoints([point], data);
    return;
  }

  const { clientWidth, width } = data.mainCanvas;
  const radius =
    ((event.pointerType === 'touch' ? FINGER_RADIUS_PX : POINT_RADIUS_PX) *
      width) /
    clientWidth;
  const clicked = points.find(
    ({ x, y }) => Math.hypot(x - point.x, y - point.y) < radius,
  );

  if (clicked) {
    removePoint(clicked, data);
  } else {
    setPoints([...points, point], data);
  }
}

/** Returns whether the hole was filled. */
async function fillSelection(
  data: ToolListenerData,
  retry?: () => void,
): Promise<boolean> {
  const { getRevision, mainCanvas, snapshot } = data;
  const { selection } = useSelectionStore.getState();

  if (!selection || useObjectStore.getState().status !== 'idle') {
    return false;
  }

  if (!liftDropped(data)) {
    const revision = getRevision();
    const filling = await runModels('filling', WAND_MODELS, retry, () =>
      fillHole(mainCanvas, selection),
    );

    if (!filling || revision !== getRevision()) {
      return false;
    }

    const { crop, patch } = filling;

    snapshot();
    getCanvasContext(mainCanvas).drawImage(
      patch,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
    );
  }

  forgetPoints();
  return true;
}

function forgetPoints(): void {
  useObjectStore.setState({ failure: null, points: [], tapLabel: undefined });
}

function handleObject(
  event: PointerEvent,
  data: ToolListenerData,
): Gesture | undefined {
  if (event.button !== MAIN_BUTTON) {
    return;
  }
  const add = () => addPoint(event, data);

  return (
    dragSelection(event, data, () => fillSelection(data), add) ??
    actOnPress(event, add)
  );
}

/** Returns what each point to add shows, without what is to be left out of it. */
async function segmentParts(
  data: ToolListenerData,
  points: ObjectPoint[],
): Promise<Uint8Array | undefined> {
  const { width } = data.mainCanvas;
  let mask: Uint8Array | undefined;

  for (const point of points.filter(({ label }) => label === 1)) {
    let part = await segment(data, [point]);
    const excluded = points.filter(
      ({ label, x, y }) => label === 0 && part[y * width + x],
    );

    if (excluded.length > 0) {
      part = await segment(data, [point, ...excluded]);
    }
    mask = mask?.map((value, index) => value | part[index]) ?? part;
  }
  return mask;
}

/** Selects what the points show, until they stop changing. */
async function segmentPoints(data: ToolListenerData): Promise<void> {
  if (segmenting) {
    return;
  }
  segmenting = true;

  await runModels(
    'segmenting',
    WAND_MODELS,
    () => void segmentPoints(data),
    async () => {
      let mask: Uint8Array | undefined;
      let points: ObjectPoint[];

      do {
        ({ points } = useObjectStore.getState());
        mask = await segmentParts(data, points);
      } while (points !== useObjectStore.getState().points);

      if (mask) {
        selectMask(mask, data.mainCanvas.width);
      }
    },
  );

  segmenting = false;
}

function setPoints(points: ObjectPoint[], data: ToolListenerData): void {
  // Points can be added while the ones before are being looked at
  if (!segmenting && useObjectStore.getState().status !== 'idle') {
    return;
  }

  if (points.some(({ label }) => label === 1)) {
    useObjectStore.setState({ points });
    void segmentPoints(data);
  } else {
    forgetPoints();
    clearSelection();
  }
}
