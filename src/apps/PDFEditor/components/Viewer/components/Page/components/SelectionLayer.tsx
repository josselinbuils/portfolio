import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { createMove } from '../../../../../store/helpers/createMove';
import { usePDFApp, usePDFState } from '../../../../../store/PDFApp';
import { setGesture } from '../../../../../store/toolActions';
import { type Point } from '../../../../../types/Geometry';
import { type PageId } from '../../../../../types/Page';
import { toFramePoint } from '../../../../../utils/frames';
import {
  canMove,
  canResize,
  getSelectedItems,
  getSelectionFrame,
  hasRatio,
} from '../../../../../utils/selection';
import { getFrameStyle } from '../helpers/getFrameStyle';
import { type Handle, resizeFrame } from '../helpers/resizeFrame';
import classes from '../Page.module.css';

export type SelectionLayerProps = {
  pageId: PageId;
  toPoint: (event: PointerEvent) => Point;
};

const CORNERS: Handle[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
/** From the right side, every 45° clockwise. */
const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
const SIDES: Handle[] = [
  { x: 0.5, y: 0 },
  { x: 1, y: 0.5 },
  { x: 0.5, y: 1 },
  { x: 0, y: 0.5 },
];

export const SelectionLayer: FunctionComponent<SelectionLayerProps> = ({
  pageId,
  toPoint,
}) => {
  const app = usePDFApp();
  const content = usePDFState(({ contents }) => contents[pageId]);
  const move = usePDFState((state) =>
    state.move?.pageId === pageId ? state.move : undefined,
  );
  const selection = usePDFState((state) =>
    state.selection?.pageId === pageId && !state.typing
      ? state.selection
      : undefined,
  );
  const gestureRef = useRef<{
    handle: Handle;
    move: NonNullable<ReturnType<typeof createMove>>;
    start: Point;
  }>(undefined);
  const items = getSelectedItems(content, selection);
  const frame = selection && (move?.to ?? getSelectionFrame(items));

  if (!frame) {
    return null;
  }
  const keepsRatio = items.some(hasRatio);

  function getHandles(): Handle[] {
    if (!items.every(canResize)) {
      return [];
    }
    const { height = 0, width = 0 } = frame ?? {};

    // A flat line only has two ends
    return [...CORNERS, ...(keepsRatio ? [] : SIDES)].filter(
      ({ x, y }) => (height > 0 || y === 0.5) && (width > 0 || x === 0.5),
    );
  }

  function handleMove(event: PointerEvent): void {
    const gesture = gestureRef.current;

    if (gesture) {
      const { from } = gesture.move;
      const start = toFramePoint(from, gesture.start);
      const end = toFramePoint(from, toPoint(event));
      const isCorner = gesture.handle.x !== 0.5 && gesture.handle.y !== 0.5;

      gesture.move.to(
        resizeFrame(
          from,
          gesture.handle,
          { x: end.x - start.x, y: end.y - start.y },
          isCorner && (keepsRatio || event.shiftKey),
        ),
      );
    }
  }

  function handleEnd(): void {
    void gestureRef.current?.move.end();
    gestureRef.current = undefined;
    setGesture(app);
  }

  return (
    <>
      {!move &&
        items.length > 1 &&
        items.map((item, index) => (
          <div
            className={classes.outline}
            // oxlint-disable-next-line react/no-array-index-key -- They only have a frame
            key={index}
            style={getFrameStyle(item.frame)}
          />
        ))}
      <div
        className={classes.selection}
        data-selection={items.some(canMove) ? '' : undefined}
        style={getFrameStyle(frame)}
      >
        {getHandles().map((handle) => (
          // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The properties have the same for the keyboard
          <div
            className={classes.handle}
            key={`${handle.x} ${handle.y}`}
            // Would select what is under the handle
            onClick={(event) => event.stopPropagation()}
            onLostPointerCapture={handleEnd}
            onPointerDown={(event) => {
              const newMove = createMove(app);

              event.stopPropagation();

              if (newMove) {
                event.currentTarget.setPointerCapture(event.pointerId);
                gestureRef.current = {
                  handle,
                  move: newMove,
                  start: toPoint(event),
                };
                setGesture(app, () => {
                  void newMove.cancel();
                  gestureRef.current = undefined;
                });
              }
            }}
            onPointerMove={handleMove}
            style={{
              '--x': handle.x,
              '--y': handle.y,
              cursor: getCursor(handle, frame.angle),
              left: handle.x * frame.width,
              top: handle.y * frame.height,
              // Out of the frame, not to hide the letters
              transform: `translate(${handle.x * 100 - 100}%, ${handle.y * 100 - 100}%)`,
            }}
          />
        ))}
      </div>
    </>
  );
};

function getCursor({ x, y }: Handle, angle: number): string {
  const handleAngle = (Math.atan2(y - 0.5, x - 0.5) * 180) / Math.PI;
  const index = Math.round((handleAngle + angle) / 45);

  return CURSORS[((index % 4) + 4) % 4];
}
