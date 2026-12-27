import { faDrawPolygon } from '@fortawesome/free-solid-svg-icons/faDrawPolygon';

import { MAIN_BUTTON } from '../../constants';
import {
  type Gesture,
  type ToolDescriptor,
  type ToolListenerData,
} from '../../types/ToolDescriptor';
import { actOnPress } from '../../utils/actOnPress';
import { getCanvasContext } from '../../utils/getCanvasContext';
import {
  getPositionInCanvas,
  type Position,
} from '../../utils/getPositionInCanvas';
import { clearSelection } from './utils/clearSelection';
import { dragSelection } from './utils/dragSelection';
import { selectMask } from './utils/selectMask';
import { toMask } from './utils/toMask';

export const lassoDescriptor = {
  description: 'Lasso select',
  dragsSelection: true,
  icon: faDrawPolygon,
  name: 'lasso' as const,
  onDeactivate: ({ overlayCanvas }) => deactivateLasso(overlayCanvas),
  onPointerDown: handleLasso,
} satisfies ToolDescriptor;

const CLOSE_THRESHOLD_PX = 10;
const DRAG_THRESHOLD_PX = 5;
/** On the screen, as the start is shown without a mouse. */
const START_RADIUS_PX = 12;

type LassoSession = {
  removeRubberBand: () => void;
  vertices: Position[];
};

let session: LassoSession | null = null;

export function deactivateLasso(overlayCanvas: HTMLCanvasElement): void {
  if (session) {
    stopSession();
    drawPreview(overlayCanvas, []);
  }
}

function drawPreview(
  overlayCanvas: HTMLCanvasElement,
  points: Position[],
  hasMouse = true,
): void {
  const context = getCanvasContext(overlayCanvas);
  context.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

  if (points.length === 0) {
    return;
  }

  const path = new Path2D();
  path.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    path.lineTo(points[i].x, points[i].y);
  }

  const scale = getScale(overlayCanvas);

  if (!hasMouse) {
    path.moveTo(points[0].x + START_RADIUS_PX * scale, points[0].y);
    path.arc(points[0].x, points[0].y, START_RADIUS_PX * scale, 0, Math.PI * 2);
  }

  context.save();
  // Stays visible when a large image is shown smaller
  context.lineWidth = Math.max(1, scale);
  context.setLineDash([4 * context.lineWidth, 4 * context.lineWidth]);
  context.lineDashOffset = 0;
  context.strokeStyle = '#ffffff';
  context.stroke(path);
  context.lineDashOffset = 4 * context.lineWidth;
  context.strokeStyle = '#000000';
  context.stroke(path);
  context.restore();
}

function finalize(
  points: Position[],
  mainCanvas: HTMLCanvasElement,
  overlayCanvas: HTMLCanvasElement,
): void {
  drawPreview(overlayCanvas, []);

  if (points.length < 3) {
    return;
  }

  const { height, width } = mainCanvas;
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d')!;
  offCtx.fillStyle = '#000';
  offCtx.fill(
    new Path2D(`M${points.map(({ x, y }) => `${x} ${y}`).join('L')}Z`),
  );

  selectMask(toMask(offscreen), width);
}

/** Pixels of the image in one of the screen. */
function getScale({ clientWidth, width }: HTMLCanvasElement): number {
  return width / clientWidth;
}

function handleLasso(
  event: PointerEvent,
  data: ToolListenerData,
): Gesture | undefined {
  if (event.button !== MAIN_BUTTON) {
    return;
  }

  const { mainCanvas, overlayCanvas } = data;
  const hasMouse = event.pointerType === 'mouse';
  const pos = getPositionInCanvas(event, mainCanvas);
  const previousSession = session;
  const vertices = previousSession?.vertices ?? [];

  if (previousSession) {
    const threshold = hasMouse
      ? CLOSE_THRESHOLD_PX
      : 2 * START_RADIUS_PX * getScale(mainCanvas);

    if (
      vertices.length > 2 &&
      Math.hypot(pos.x - vertices[0].x, pos.y - vertices[0].y) <= threshold
    ) {
      return actOnPress(event, () => {
        stopSession();
        finalize(vertices, mainCanvas, overlayCanvas);
      });
    }
  } else {
    const drag = dragSelection(event, data);

    if (drag) {
      return drag;
    }
    clearSelection();
  }

  const points = [...vertices, pos];
  let isFreehand = false;

  return {
    cancel: () => drawPreview(overlayCanvas, vertices, hasMouse),
    end: (upEvent) => {
      if (isFreehand) {
        points.push(getPositionInCanvas(upEvent, mainCanvas));
      }
      if (isFreehand && !previousSession) {
        finalize(points, mainCanvas, overlayCanvas);
      } else {
        startSession(points, data, hasMouse);
      }
    },
    move: (moveEvent) => {
      const movePos = getPositionInCanvas(moveEvent, mainCanvas);

      isFreehand ||=
        Math.hypot(movePos.x - pos.x, movePos.y - pos.y) >= DRAG_THRESHOLD_PX;

      if (isFreehand) {
        points.push(movePos);
        drawPreview(overlayCanvas, points, hasMouse);
      }
    },
  };
}

/** Waits for the next vertex, with a line that goes to the pointer. */
function startSession(
  vertices: Position[],
  { mainCanvas, overlayCanvas }: ToolListenerData,
  hasMouse: boolean,
): void {
  function onPointerMove(event: PointerEvent) {
    // Not the ones of a press
    if (event.buttons !== 1) {
      drawPreview(
        overlayCanvas,
        [...vertices, getPositionInCanvas(event, mainCanvas)],
        hasMouse,
      );
    }
  }

  stopSession();
  drawPreview(overlayCanvas, vertices, hasMouse);
  window.addEventListener('pointermove', onPointerMove);
  session = {
    removeRubberBand: () =>
      window.removeEventListener('pointermove', onPointerMove),
    vertices,
  };
}

function stopSession(): void {
  session?.removeRubberBand();
  session = null;
}
