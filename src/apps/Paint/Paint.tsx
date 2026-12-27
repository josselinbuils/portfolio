import cn from 'classnames';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { useEventListener } from '@/platform/hooks/useEventListener';
import { useFileDrop } from '@/platform/hooks/useFileDrop';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useMediaQuery } from '@/platform/hooks/useMediaQuery';
import { download } from '@/platform/utils/download';
import { isTyping } from '@/platform/utils/isTyping';
import { throttle } from '@/platform/utils/throttle';

import { BrushCursor } from './components/BrushCursor/BrushCursor';
import { SelectionOutline } from './components/SelectionOutline/SelectionOutline';
import { CompactToolbar } from './components/Toolbar/CompactToolbar';
import { PaletteTools } from './components/Toolbar/PaletteTools';
import { Toolbar } from './components/Toolbar/Toolbar';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MIDDLE_BUTTON,
  PIXELS_PER_WHEEL_LINE,
  ZOOM_DELTA_MAX,
  ZOOM_LEVELS,
  ZOOM_TOLERANCE,
} from './constants';
import { getUndoMax } from './helpers/getUndoMax';
import { isBlank } from './helpers/isBlank';
import { loadImage } from './helpers/loadImage';
import { type Pinch } from './helpers/trackPointers';
import { boundView, toViewPoint, type View, zoomView } from './helpers/view';
import { usePointers } from './hooks/usePointers';
import { useStoredImage } from './hooks/useStoredImage';
import classes from './Paint.module.css';
import { ObjectPanel } from './tools/object/components/ObjectPanel/ObjectPanel';
import { ObjectPoints } from './tools/object/components/ObjectPoints/ObjectPoints';
import { enlargeImage } from './tools/object/enlargeImage';
import { stopVision } from './tools/object/helpers/vision/vision';
import {
  blurBackground,
  cutOut,
  eraseSelection,
  removePoint,
} from './tools/object/object';
import { useObjectStore } from './tools/object/useObjectStore';
import { Palette } from './tools/palette/components/Palette/Palette';
import { useSelectionStore } from './tools/selection/useSelectionStore';
import { clearSelection } from './tools/selection/utils/clearSelection';
import { copyImage } from './tools/selection/utils/copyImage';
import { cutSelectedArea } from './tools/selection/utils/cutSelectedArea';
import { deleteSelection } from './tools/selection/utils/deleteSelection';
import { pasteImage } from './tools/selection/utils/pasteImage';
import { selectRect } from './tools/selection/utils/selectRect';
import { type Tool, tools } from './tools/tools';
import {
  type Gesture,
  type Revision,
  type ToolDescriptor,
  type ToolListenerData,
} from './types/ToolDescriptor';
import { computeFitCanvasSize } from './utils/computeFitCanvasSize';
import { computeFitZoom } from './utils/computeFitZoom';
import { getCanvasContext } from './utils/getCanvasContext';
import {
  getPositionInCanvas,
  type Position,
} from './utils/getPositionInCanvas';

const INITIAL_VIEW: View = { x: 0, y: 0, zoom: 1 };
/** In both directions. */
const PHONE_QUERY =
  '(pointer: coarse) and ((max-width: 580px) or (max-height: 500px))';

type UndoRedoState = { redoStack: ImageData[]; undoStack: ImageData[] };

export const Paint: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [currentTool, setCurrentTool] = useState<Tool>('pencil');
  const [status, setStatus] = useState('');
  const [undoRedoState, setUndoRedoState] = useState<UndoRedoState>({
    redoStack: [],
    undoStack: [],
  });
  const [canvasSize, setCanvasSize] = useState({
    height: CANVAS_HEIGHT,
    width: CANVAS_WIDTH,
  });
  const [view, setView] = useState<View>(INITIAL_VIEW);
  const [firstImage, setFirstImage] = useState<'blank' | 'loading' | 'stored'>(
    'loading',
  );
  const [isPanning, setIsPanning] = useState(false);
  const mainRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewportInnerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingImageRef = useRef<HTMLImageElement | ImageData | null>(null);
  const revisionRef = useRef<Revision>({});
  /** What was there before the last change of the image. */
  const lastChangeRef = useRef<{
    history: UndoRedoState;
    imageData: ImageData;
    revision: Revision;
  }>(undefined);
  const moveViewRef = useDynamicRef(moveView);
  const resetToolRef = useDynamicRef(resetTool);
  const viewportSize = useElementSize(viewportRef);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const CurrentToolbar = isPhone ? CompactToolbar : Toolbar;
  const toolDescriptor = tools.find(
    ({ name }) => name === currentTool,
  ) as ToolDescriptor;

  const isUsingModels = useObjectStore(
    ({ failure, status: modelStatus }) =>
      failure !== null || modelStatus !== 'idle',
  );
  const isSelecting = toolDescriptor.dragsSelection ?? false;
  const isUntouched =
    firstImage !== 'stored' &&
    undoRedoState.undoStack.length + undoRedoState.redoStack.length === 0;
  const isWand = currentTool === 'object';

  // Draws before the canvas is shown with its new size
  useLayoutEffect(() => {
    if (!mainRef.current) {
      return;
    }
    const context = getCanvasContext(mainRef.current);

    revisionRef.current = {};

    if (pendingImageRef.current instanceof ImageData) {
      context.putImageData(pendingImageRef.current, 0, 0);
    } else if (pendingImageRef.current) {
      context.clearRect(0, 0, canvasSize.width, canvasSize.height);
      context.drawImage(pendingImageRef.current, 0, 0);
    } else {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvasSize.width, canvasSize.height);
    }
    pendingImageRef.current = null;
  }, [canvasSize]);

  // Tool sessions and the selection live outside the component. A layout effect
  // is cleaned up while the canvases are still there.
  useLayoutEffect(
    () => () => {
      resetToolRef.current();
      stopVision();
    },
    [resetToolRef],
  );

  // After the effect above, since a tool can still draw when it is reset
  const handleImageChange = useStoredImage(mainRef, (image) => {
    if (image && isUntouched && viewportRef.current) {
      showImage(image, image.naturalHeight, image.naturalWidth);
    }
    setFirstImage(image ? 'stored' : 'blank');
  });

  // The window can still change size once open, as when it starts maximised
  useLayoutEffect(() => {
    if (!viewportRef.current || !isUntouched) {
      return;
    }
    const newCanvasSize = computeFitCanvasSize(viewportRef.current);

    setCanvasSize(newCanvasSize);
    setStatus(`${newCanvasSize.width} × ${newCanvasSize.height}`);
  }, [isUntouched, viewportSize]);

  function snapshot() {
    if (!mainRef.current) {
      return;
    }
    const canvas = mainRef.current;
    const imageData = getCanvasContext(canvas).getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    );

    const revision = revisionRef.current;

    revisionRef.current = {};
    handleImageChange();

    // A tool can hold this function through several renders
    setUndoRedoState((history) => {
      lastChangeRef.current = { history, imageData, revision };

      return {
        redoStack: [],
        undoStack: [
          ...history.undoStack.slice(-getUndoMax(imageData.data.length)),
          imageData,
        ],
      };
    });
  }

  function restore(imageData: ImageData) {
    const { height, width } = imageData;

    handleImageChange();

    if (height !== canvasSize.height || width !== canvasSize.width) {
      showImage(imageData, height, width);
      return;
    }

    revisionRef.current = {};
    getCanvasContext(mainRef.current!).putImageData(imageData, 0, 0);

    // The moved content is no longer inside the selection
    if (useSelectionStore.getState().selection?.dropped) {
      clearSelection();
    }
  }

  function undo() {
    const { redoStack, undoStack } = undoRedoState;

    if (!undoStack.length || !mainRef.current) {
      return;
    }
    const canvas = mainRef.current;
    const context = getCanvasContext(canvas);

    setUndoRedoState({
      redoStack: [
        ...redoStack,
        context.getImageData(0, 0, canvas.width, canvas.height),
      ],
      undoStack: undoStack.slice(0, -1),
    });

    const previousImageData = undoStack.at(-1);

    if (previousImageData) {
      restore(previousImageData);
    }
  }

  function redo() {
    const { redoStack, undoStack } = undoRedoState;

    if (!redoStack.length || !mainRef.current) {
      return;
    }
    const canvas = mainRef.current;
    const context = getCanvasContext(canvas);

    setUndoRedoState({
      redoStack: redoStack.slice(0, -1),
      undoStack: [
        ...undoStack,
        context.getImageData(0, 0, canvas.width, canvas.height),
      ],
    });

    const nextImageData = redoStack.at(-1);

    if (nextImageData) {
      restore(nextImageData);
    }
  }

  function resetTool() {
    toolDescriptor.onDeactivate?.(createListenerData());
    useObjectStore.setState({ failure: null });
    clearSelection();
  }

  function setTool(name: Tool) {
    toolDescriptor.onDeactivate?.(createListenerData());
    useObjectStore.setState({ failure: null });
    setCurrentTool(name);
  }

  function openImage() {
    fileInputRef.current?.click();
  }

  async function handleImageFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    // Lets the same file be opened again
    input.value = '';

    const image = file && (await readImage(file));

    if (image) {
      replaceImage(image, image.naturalHeight, image.naturalWidth);
    }
  }

  async function readImage(file: File): Promise<HTMLImageElement | undefined> {
    try {
      return await loadImage(file);
    } catch {
      useObjectStore.setState({
        failure: { message: 'This file cannot be opened as an image.' },
      });
    }
  }

  /** Adds an image around a point, or in place of a blank one that is smaller. */
  async function insertImage(file: File, center: Position) {
    const image = await readImage(file);

    if (!image) {
      return;
    }
    resetToolRef.current();

    const data = createListenerData();
    const { mainCanvas } = data;
    const { naturalHeight, naturalWidth } = image;

    if (
      (naturalHeight > mainCanvas.height || naturalWidth > mainCanvas.width) &&
      isBlank(mainCanvas)
    ) {
      replaceImage(image, naturalHeight, naturalWidth);
      return;
    }
    if (!isSelecting) {
      setCurrentTool('select');
    }
    pasteImage(image, center, data);
  }

  const { coverProps, dropProps, isDraggingFiles } = useFileDrop(
    ([file], event) => {
      windowRef.current?.focus();
      void insertImage(file, getPositionInCanvas(event, mainRef.current!));
    },
  );

  function handlePaste(event: ClipboardEvent) {
    if (isTyping(event)) {
      return;
    }
    const file = event.clipboardData?.files[0];

    event.preventDefault();

    if (file) {
      // In the middle of the window
      void insertImage(file, {
        x: canvasSize.width / 2 - view.x / view.zoom,
        y: canvasSize.height / 2 - view.y / view.zoom,
      });
    } else {
      useObjectStore.setState({
        failure: { message: 'There is no image to paste.' },
      });
    }
  }

  /** Starts with a blank image when there is none. */
  function replaceImage(
    image: HTMLImageElement | ImageData | null,
    height: number,
    width: number,
  ) {
    resetToolRef.current();
    snapshot();
    showImage(image, height, width);
  }

  /** Resizes the canvas to the image, which it draws once it has its new size. */
  function showImage(
    image: HTMLImageElement | ImageData | null,
    height: number,
    width: number,
  ) {
    resetToolRef.current();
    pendingImageRef.current = image;
    setCanvasSize({ height, width });
    setStatus(`${width} × ${height}`);
    fitView(height, width);
  }

  function fitView(height: number, width: number) {
    setView({
      ...INITIAL_VIEW,
      zoom: computeFitZoom(viewportRef.current!, width, height),
    });
  }

  function enlarge() {
    resetTool();
    void enlargeImage(createListenerData(), (image) =>
      showImage(image, image.height, image.width),
    );
  }

  function saveImage() {
    if (!mainRef.current) {
      return;
    }
    mainRef.current.toBlob((blob) => {
      if (blob) {
        download('image.png', blob);
      }
    });
  }

  function clearCanvas() {
    const { height, width } = computeFitCanvasSize(viewportRef.current!);

    replaceImage(null, height, width);
  }

  function crop() {
    const image = cutSelectedArea(mainRef.current!);

    if (image) {
      replaceImage(image, image.height, image.width);
    }
  }

  function deleteContent() {
    (toolDescriptor.deleteContent ?? deleteSelection)(createListenerData());
  }

  function createListenerData(): ToolListenerData {
    if (!mainRef.current || !overlayRef.current || !viewportInnerRef.current) {
      throw new Error('Canvas or viewport refs null');
    }
    return {
      getRevision: () => revisionRef.current,
      mainCanvas: mainRef.current,
      overlayCanvas: overlayRef.current,
      snapshot,
      viewportElement: viewportInnerRef.current,
    };
  }

  function startGesture(event: PointerEvent): Gesture {
    if (event.pointerType !== 'mouse') {
      // As a press of the mouse does, which ends the text being typed
      windowRef.current?.windowRef.current?.focus();
    }
    const { selection } = useSelectionStore.getState();
    const data = createListenerData();
    let isDropped = false;

    lastChangeRef.current = undefined;
    useObjectStore.setState({ failure: null });

    const gesture = toolDescriptor.onPointerDown(event, {
      ...data,
      // Refuses what the gesture is still waiting for once it is dropped
      getRevision: () => (isDropped ? {} : revisionRef.current),
    });

    return {
      cancel: () => {
        const { mainCanvas, overlayCanvas } = data;
        const { height, width } = overlayCanvas;

        isDropped = true;
        getCanvasContext(overlayCanvas).clearRect(0, 0, width, height);
        useSelectionStore.setState({ selection });

        if (lastChangeRef.current) {
          const { history, imageData, revision } = lastChangeRef.current;

          getCanvasContext(mainCanvas).putImageData(imageData, 0, 0);
          revisionRef.current = revision;
          setUndoRedoState(history);
          handleImageChange();
        }
        gesture?.cancel?.();
      },
      end: (upEvent) => {
        gesture?.end?.(upEvent);

        // It can be stored in the middle of a stroke, when the hand is lifted
        if (lastChangeRef.current) {
          handleImageChange();
        }
      },
      move: gesture?.move,
    };
  }

  function pinch({ from, ratio, to }: Pinch) {
    const center = toViewPoint(viewportRef.current!, to);

    moveView(({ x, y, zoom }) =>
      zoomView(
        { x: x + to.x - from.x, y: y + to.y - from.y, zoom },
        zoom * ratio,
        center,
      ),
    );
  }

  usePointers(viewportRef, mainRef, {
    onPinch: pinch,
    onStart: startGesture,
    startsAtOnce: ({ pointerType }) =>
      pointerType === 'mouse' || (toolDescriptor.startsAtOnce ?? false),
  });

  useEffect(() => {
    const onPointerMove = throttle((event: PointerEvent) => {
      if (!mainRef.current) {
        return;
      }
      const { x, y } = getPositionInCanvas(event, mainRef.current);
      const { height, width } = mainRef.current;
      setStatus(
        `${String(x).padStart(4, ' ')}, ${String(y).padStart(4, ' ')}   ·   ${width} × ${height}`,
      );
    }, 33);

    window.addEventListener('pointermove', onPointerMove);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  function moveView(move: (view: View) => View) {
    const { clientHeight: height, clientWidth: width } = viewportRef.current!;

    setView((currentView) =>
      boundView(move(currentView), canvasSize, { height, width }),
    );
  }

  function stepZoom(level: number | undefined) {
    if (level !== undefined) {
      moveView((currentView) => zoomView(currentView, level));
    }
  }

  function zoomIn() {
    stepZoom(ZOOM_LEVELS.find((level) => level > view.zoom + ZOOM_TOLERANCE));
  }

  function zoomOut() {
    stepZoom(
      ZOOM_LEVELS.findLast((level) => level < view.zoom - ZOOM_TOLERANCE),
    );
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const effectAbortController = new AbortController();

    function pan(deltaX: number, deltaY: number) {
      moveViewRef.current(({ x, y, zoom }) => ({
        x: x + deltaX,
        y: y + deltaY,
        zoom,
      }));
    }

    function handleWheel(event: WheelEvent) {
      event.preventDefault();

      const pixels =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? PIXELS_PER_WHEEL_LINE
          : 1;
      const deltaX = event.deltaX * pixels;
      const deltaY = event.deltaY * pixels;

      if (!event.ctrlKey && !event.metaKey) {
        pan(-deltaX, -deltaY);
        return;
      }

      const pointer = toViewPoint(viewport!, {
        x: event.clientX,
        y: event.clientY,
      });
      // Follows the fingers of a pinch, a notch of a wheel being a lot more
      const zoomDelta = Math.min(
        Math.max(deltaY, -ZOOM_DELTA_MAX),
        ZOOM_DELTA_MAX,
      );

      moveViewRef.current((currentView) =>
        zoomView(
          currentView,
          currentView.zoom * Math.exp(-zoomDelta / 100),
          pointer,
        ),
      );
    }

    function handleMiddleMouseDown(event: MouseEvent) {
      if (event.button !== MIDDLE_BUTTON) {
        return;
      }
      event.preventDefault();

      let { clientX, clientY } = event;

      setIsPanning(true);

      function onMouseMove(moveEvent: MouseEvent) {
        pan(moveEvent.clientX - clientX, moveEvent.clientY - clientY);
        ({ clientX, clientY } = moveEvent);
      }

      function onMouseUp() {
        panAbortController.abort();
        setIsPanning(false);
      }

      // Listeners are removed on mouse up. If the effect is cleaned up in the
      // middle of a pan, the pan is ended as if the mouse button was released.
      const panAbortController = new AbortController();
      const { signal } = panAbortController;

      window.addEventListener('mousemove', onMouseMove, { signal });
      window.addEventListener('mouseup', onMouseUp, { signal });
      effectAbortController.signal.addEventListener('abort', onMouseUp, {
        signal,
      });
    }

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    viewport.addEventListener('mousedown', handleMiddleMouseDown);

    return () => {
      effectAbortController.abort();
      viewport.removeEventListener('wheel', handleWheel);
      viewport.removeEventListener('mousedown', handleMiddleMouseDown);
    };
  }, [moveViewRef]);

  // Gives the image without the permission that the key would need
  useEventListener('paste', handlePaste, active);

  useKeyMap(
    {
      // In a text field, these keys edit the text
      'Backspace,Delete': (event) => !isTyping(event) && deleteContent(),
      'CtrlCmd+A': (event) =>
        !isTyping(event) && selectRect({ ...canvasSize, x: 0, y: 0 }),
      'CtrlCmd+C': (event) =>
        !isTyping(event) && copyImage(createListenerData()),
      'CtrlCmd+S': saveImage,
      'CtrlCmd+X': (event) => {
        if (isTyping(event)) {
          return false;
        }
        void copyImage(createListenerData());
        deleteContent();
      },
      'CtrlCmd+Y,CtrlCmd+Shift+Z': (event) => !isTyping(event) && redo(),
      'CtrlCmd+Z': (event) => !isTyping(event) && undo(),
      Escape: resetTool,
    },
    active,
  );

  useKeyMap(
    Object.fromEntries(
      toolDescriptor.shortcuts?.map(({ handler, keyStr }) => [
        keyStr,
        (event: KeyboardEvent) => handler(event, createListenerData()),
      ]) ?? [],
    ),
    active,
  );

  const viewportCursor = isPanning
    ? classes.cursorGrab
    : currentTool === 'text'
      ? classes.cursorText
      : currentTool === 'paintBucket'
        ? classes.cursorBucket
        : classes.cursorCrosshair;

  return (
    <Window
      active={active}
      minHeight={640}
      minWidth={1100}
      ref={windowRef}
      resizable
      title="Paint"
      {...injectedWindowProps}
    >
      <div className={classes.paint} {...dropProps}>
        <CurrentToolbar
          canRedo={undoRedoState.redoStack.length > 0}
          canUndo={undoRedoState.undoStack.length > 0}
          onClear={clearCanvas}
          onEnlarge={enlarge}
          onOpenImage={openImage}
          onRedo={redo}
          onResetZoom={() =>
            isPhone
              ? fitView(canvasSize.height, canvasSize.width)
              : setView(INITIAL_VIEW)
          }
          onSaveImage={saveImage}
          onSetTool={setTool}
          onUndo={undo}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          tool={currentTool}
          zoom={view.zoom}
        />

        <div className={cn(classes.viewport, viewportCursor)} ref={viewportRef}>
          <div
            className={classes.viewportInner}
            ref={viewportInnerRef}
            style={{
              '--zoom': view.zoom,
              height: canvasSize.height * view.zoom,
              transform: `translate(${view.x}px, ${view.y}px)`,
              visibility: firstImage === 'loading' ? 'hidden' : undefined,
              width: canvasSize.width * view.zoom,
            }}
          >
            <canvas
              className={cn(classes.canvasLayer, classes.mainCanvas)}
              height={canvasSize.height}
              onContextMenu={(event) => event.preventDefault()}
              ref={mainRef}
              width={canvasSize.width}
            />
            <canvas
              className={cn(classes.canvasLayer, classes.overlayCanvas)}
              height={canvasSize.height}
              ref={overlayRef}
              width={canvasSize.width}
            />
            <SelectionOutline {...canvasSize} isMovable={isSelecting} />
            {isWand && (
              <ObjectPoints
                {...canvasSize}
                onRemove={(point) => removePoint(point, createListenerData())}
              />
            )}
          </div>
          {['eraser', 'pencil'].includes(currentTool) && (
            <BrushCursor zoom={view.zoom} />
          )}
        </div>
        <Palette
          status={status}
          tools={
            isPhone && <PaletteTools onSetTool={setTool} tool={currentTool} />
          }
        >
          {(isSelecting || isUsingModels) && (
            <ObjectPanel
              isSelecting={isSelecting}
              isWand={isWand}
              onBlur={() => blurBackground(createListenerData())}
              onCrop={crop}
              onCutOut={() => cutOut(createListenerData())}
              onDelete={deleteContent}
              onDeselect={resetTool}
              onErase={() => eraseSelection(createListenerData())}
            />
          )}
        </Palette>
        <input
          accept="image/*"
          onChange={handleImageFile}
          ref={fileInputRef}
          style="position:absolute;width:0;height:0;opacity:0;pointer-events:none"
          type="file"
        />
        {isDraggingFiles && (
          <div className={classes.dropZone} {...coverProps}>
            Drop an image to add it
          </div>
        )}
      </div>
    </Window>
  );
};

export default Paint;
