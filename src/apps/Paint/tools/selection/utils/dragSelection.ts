import {
  type Revision,
  type ToolListenerData,
} from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { getPositionInCanvas } from '../../../utils/getPositionInCanvas';
import { useSelectionStore } from '../useSelectionStore';
import { clearSelection } from './clearSelection';
import { deleteSelection } from './deleteSelection';
import { dropPiece } from './dropPiece';
import { getPiece } from './getPiece';
import { toPath } from './toPath';

const DRAG_THRESHOLD_PX = 4;

type Drag = {
  piece: HTMLCanvasElement;
  removal: Promise<Revision | undefined>; // undefined when it failed
};

/**
 * Moves the content of the selection when the event starts inside it. Returns
 * whether it does.
 *
 * `removeContent` makes the hole in the image, `onClick` runs when the mouse is
 * released without a move.
 */
export function dragSelection(
  event: MouseEvent,
  data: ToolListenerData,
  removeContent = () => {
    deleteSelection(data);
    return Promise.resolve(true);
  },
  onClick = clearSelection,
): boolean {
  const { getRevision, mainCanvas, overlayCanvas } = data;
  const context = getCanvasContext(mainCanvas);
  const overlayContext = getCanvasContext(overlayCanvas);
  const { selection } = useSelectionStore.getState();
  const start = getPositionInCanvas(event, mainCanvas);

  if (
    !selection ||
    !context.isPointInPath(toPath(selection), start.x, start.y)
  ) {
    return false;
  }

  const origin = selection;
  let drag: Drag | undefined;
  let moved = origin;

  function drawPiece(piece?: HTMLCanvasElement) {
    overlayContext.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

    if (piece) {
      overlayContext.drawImage(piece, moved.x, moved.y);
    }
  }

  function onMouseMove(moveEvent: MouseEvent) {
    const distance = Math.hypot(
      moveEvent.clientX - event.clientX,
      moveEvent.clientY - event.clientY,
    );

    if (!drag && distance < DRAG_THRESHOLD_PX) {
      return;
    }

    drag ??= {
      piece: getPiece(data, origin),
      removal: removeContent().then((removed) =>
        removed ? getRevision() : undefined,
      ),
    };

    const { x, y } = getPositionInCanvas(moveEvent, mainCanvas);

    moved = {
      ...origin,
      x: origin.x + x - start.x,
      y: origin.y + y - start.y,
    };
    useSelectionStore.setState({ selection: moved });
    drawPiece(drag.piece);
  }

  function onMouseUp() {
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);

    if (drag) {
      void drop(drag);
    } else {
      onClick();
    }
  }

  async function drop({ piece, removal }: Drag) {
    const revision = await removal;

    drawPiece();

    moved = revision === getRevision() ? dropPiece(data, piece, moved) : origin;

    // The user can have changed the selection while the hole was being made
    if (useSelectionStore.getState().selection?.outline === origin.outline) {
      useSelectionStore.setState({ selection: moved });
    }
  }

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  return true;
}
