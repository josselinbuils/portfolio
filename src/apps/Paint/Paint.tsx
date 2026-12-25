import cn from 'classnames';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { download } from '@/platform/utils/download';
import { throttle } from '@/platform/utils/throttle';

import { SelectionOutline } from './components/SelectionOutline/SelectionOutline';
import { Toolbar } from './components/Toolbar/Toolbar';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MIDDLE_BUTTON,
  PIXELS_PER_WHEEL_LINE,
  ZOOM_LEVELS,
} from './constants';
import { getUndoMax } from './helpers/getUndoMax';
import { isTyping } from './helpers/isTyping';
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
import { deleteSelection } from './tools/selection/utils/deleteSelection';
import { selectRect } from './tools/selection/utils/selectRect';
import { type Tool, tools } from './tools/tools';
import {
  type Revision,
  type ToolDescriptor,
  type ToolListenerData,
} from './types/ToolDescriptor';
import { computeFitCanvasSize } from './utils/computeFitCanvasSize';
import { computeFitZoom } from './utils/computeFitZoom';
import { getCanvasContext } from './utils/getCanvasContext';
import { getPositionInCanvas } from './utils/getPositionInCanvas';

export const Paint: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [currentTool, setCurrentTool] = useState<Tool>('pencil');
  const [status, setStatus] = useState('');
  const [undoRedoState, setUndoRedoState] = useState<{
    redoStack: ImageData[];
    undoStack: ImageData[];
  }>({
    redoStack: [],
    undoStack: [],
  });
  const [canvasSize, setCanvasSize] = useState({
    height: CANVAS_HEIGHT,
    width: CANVAS_WIDTH,
  });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const pendingPanOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const panOffsetRef = useRef({ x: 0, y: 0 });
  const [panOffsetStyle, setPanOffsetStyle] = useState('translate(0px, 0px)');
  const mainRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewportInnerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingImageRef = useRef<HTMLImageElement | ImageData | null>(null);
  const revisionRef = useRef<Revision>({});
  const resetToolRef = useDynamicRef(resetTool);
  const toolDescriptor = tools.find(
    ({ name }) => name === currentTool,
  ) as ToolDescriptor;

  const isUsingModels = useObjectStore(
    ({ failure, status: modelStatus }) =>
      failure !== null || modelStatus !== 'idle',
  );
  const isWand = currentTool === 'object';

  function resetPanOffset() {
    panOffsetRef.current = { x: 0, y: 0 };
    pendingPanOffsetRef.current = null;
    setPanOffsetStyle('translate(0px, 0px)');
  }

  useEffect(() => {
    if (!mainRef.current) {
      return;
    }
    const context = getCanvasContext(mainRef.current);

    revisionRef.current = {};

    if (pendingImageRef.current instanceof ImageData) {
      context.putImageData(pendingImageRef.current, 0, 0);
    } else if (pendingImageRef.current) {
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

  useLayoutEffect(() => {
    if (!viewportRef.current) {
      return;
    }
    const newCanvasSize = computeFitCanvasSize(viewportRef.current);

    setCanvasSize(newCanvasSize);
    setStatus(`${newCanvasSize.width} × ${newCanvasSize.height}`);
  }, []);

  useLayoutEffect(() => {
    if (pendingPanOffsetRef.current) {
      const { x, y } = pendingPanOffsetRef.current;
      panOffsetRef.current = { x, y };
      if (viewportInnerRef.current) {
        viewportInnerRef.current.style.transform = `translate(${x}px, ${y}px)`;
      }
      setPanOffsetStyle(`translate(${x}px, ${y}px)`);
      pendingPanOffsetRef.current = null;
    }
  }, [zoom, canvasSize]);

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

    revisionRef.current = {};

    // A tool can hold this function through several renders
    setUndoRedoState(({ undoStack }) => ({
      redoStack: [],
      undoStack: [
        ...undoStack.slice(-getUndoMax(imageData.data.length)),
        imageData,
      ],
    }));
  }

  function restore(imageData: ImageData) {
    const { height, width } = imageData;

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

  function handleImageFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      setUndoRedoState({ redoStack: [], undoStack: [] });
      showImage(img, img.naturalHeight, img.naturalWidth);
      URL.revokeObjectURL(url);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };

    img.src = url;
  }

  /** Resizes the canvas to the image, which it draws once it has its new size. */
  function showImage(
    image: HTMLImageElement | ImageData,
    height: number,
    width: number,
  ) {
    resetToolRef.current();
    pendingImageRef.current = image;
    setCanvasSize({ height, width });
    setStatus(`${width} × ${height}`);
    setZoom(computeFitZoom(viewportRef.current!, width, height));
    resetPanOffset();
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
      if (!blob) {
        return;
      }
      const url = URL.createObjectURL(blob);
      download('image.png', url);
      URL.revokeObjectURL(url);
    });
  }

  function clearCanvas() {
    if (!confirm('Start a new image? Unsaved work will be lost.')) {
      return;
    }
    resetTool();
    setUndoRedoState({ redoStack: [], undoStack: [] });
    setZoom(1);
    resetPanOffset();
    if (!viewportRef.current) {
      return;
    }
    setCanvasSize(computeFitCanvasSize(viewportRef.current));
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

  function onMouseDown(event: MouseEvent) {
    if (event.button === MIDDLE_BUTTON) {
      return;
    }

    if (!mainRef.current || !overlayRef.current) {
      return;
    }

    toolDescriptor.onMouseDown(event, createListenerData());
  }

  useEffect(() => {
    const onMouseMove = throttle((event: MouseEvent) => {
      if (!mainRef.current) {
        return;
      }
      const { x, y } = getPositionInCanvas(event, mainRef.current);
      const { height, width } = mainRef.current;
      setStatus(
        `${String(x).padStart(4, ' ')}, ${String(y).padStart(4, ' ')}   ·   ${width} × ${height}`,
      );
    }, 33);

    window.addEventListener('mousemove', onMouseMove);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  function applyZoom(newZoom: number) {
    const zoomRatio = newZoom / zoom;
    pendingPanOffsetRef.current = {
      x: panOffsetRef.current.x * zoomRatio,
      y: panOffsetRef.current.y * zoomRatio,
    };
    setZoom(newZoom);
  }

  function zoomIn() {
    const level = ZOOM_LEVELS.find((l) => l > zoom);

    if (level !== undefined) {
      applyZoom(level);
    }
  }

  function zoomOut() {
    const level = [...ZOOM_LEVELS].reverse().find((l) => l < zoom);

    if (level !== undefined) {
      applyZoom(level);
    }
  }

  function resetZoom() {
    resetPanOffset();
    setZoom(1);
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const effectAbortController = new AbortController();

    /** Keeps a part of the canvas in the viewport. */
    function panTo(x: number, y: number) {
      if (!viewportRef.current || !viewportInnerRef.current) {
        return;
      }
      const { clientHeight, clientWidth } = viewportRef.current;
      const style = window.getComputedStyle(viewportRef.current);
      const paddingLeft = parseFloat(style.paddingLeft);
      const paddingTop = parseFloat(style.paddingTop);
      const availableWidth =
        clientWidth - paddingLeft - parseFloat(style.paddingRight);
      const availableHeight =
        clientHeight - paddingTop - parseFloat(style.paddingBottom);
      const canvasDisplayWidth = canvasSize.width * zoom;
      const canvasDisplayHeight = canvasSize.height * zoom;

      // Natural canvas origin: centered when canvas fits, at padding edge when large.
      const naturalCanvasLeft =
        paddingLeft + Math.max(0, (availableWidth - canvasDisplayWidth) / 2);
      const naturalCanvasTop =
        paddingTop + Math.max(0, (availableHeight - canvasDisplayHeight) / 2);

      panOffsetRef.current = {
        x: Math.max(
          40 - canvasDisplayWidth - naturalCanvasLeft,
          Math.min(clientWidth - 40 - naturalCanvasLeft, x),
        ),
        y: Math.max(
          40 - canvasDisplayHeight - naturalCanvasTop,
          Math.min(clientHeight - 40 - naturalCanvasTop, y),
        ),
      };
      viewportInnerRef.current.style.transform = `translate(${panOffsetRef.current.x}px, ${panOffsetRef.current.y}px)`;
    }

    function savePan() {
      setPanOffsetStyle(
        `translate(${panOffsetRef.current.x}px, ${panOffsetRef.current.y}px)`,
      );
    }

    function handleWheel(event: WheelEvent) {
      event.preventDefault();

      if (!event.ctrlKey && !event.metaKey) {
        const { x, y } = panOffsetRef.current;
        const pixels =
          event.deltaMode === WheelEvent.DOM_DELTA_LINE
            ? PIXELS_PER_WHEEL_LINE
            : 1;

        panTo(x - event.deltaX * pixels, y - event.deltaY * pixels);
        savePan();
        return;
      }

      const currentViewport = viewportRef.current;
      if (!currentViewport) {
        return;
      }

      const newZoom =
        event.deltaY < 0
          ? ZOOM_LEVELS.find((level) => level > zoom)
          : [...ZOOM_LEVELS].reverse().find((level) => level < zoom);

      if (newZoom === undefined) {
        return;
      }

      const viewportRect = currentViewport.getBoundingClientRect();
      const cursorX = event.clientX - viewportRect.left;
      const cursorY = event.clientY - viewportRect.top;
      const viewportStyle = window.getComputedStyle(currentViewport);
      const paddingLeft = parseFloat(viewportStyle.paddingLeft);
      const paddingRight = parseFloat(viewportStyle.paddingRight);
      const paddingTop = parseFloat(viewportStyle.paddingTop);
      const paddingBottom = parseFloat(viewportStyle.paddingBottom);
      const availableWidth =
        currentViewport.clientWidth - paddingLeft - paddingRight;
      const availableHeight =
        currentViewport.clientHeight - paddingTop - paddingBottom;

      const prevCanvasDisplayWidth = canvasSize.width * zoom;
      const prevCanvasDisplayHeight = canvasSize.height * zoom;
      const newCanvasDisplayWidth = canvasSize.width * newZoom;
      const newCanvasDisplayHeight = canvasSize.height * newZoom;

      // Natural margin is the centering offset flex gives when canvas fits the
      // viewport; it clamps to 0 when the canvas is larger (margin: auto → 0).
      const prevNaturalMarginX = Math.max(
        0,
        (availableWidth - prevCanvasDisplayWidth) / 2,
      );
      const prevNaturalMarginY = Math.max(
        0,
        (availableHeight - prevCanvasDisplayHeight) / 2,
      );
      const newNaturalMarginX = Math.max(
        0,
        (availableWidth - newCanvasDisplayWidth) / 2,
      );
      const newNaturalMarginY = Math.max(
        0,
        (availableHeight - newCanvasDisplayHeight) / 2,
      );

      // Canvas pixel under the cursor before zoom — must stay there after zoom.
      const prevCanvasLeft =
        paddingLeft + prevNaturalMarginX + panOffsetRef.current.x;
      const prevCanvasTop =
        paddingTop + prevNaturalMarginY + panOffsetRef.current.y;
      const imageX = (cursorX - prevCanvasLeft) / zoom;
      const imageY = (cursorY - prevCanvasTop) / zoom;

      pendingPanOffsetRef.current = {
        x: cursorX - paddingLeft - newNaturalMarginX - imageX * newZoom,
        y: cursorY - paddingTop - newNaturalMarginY - imageY * newZoom,
      };
      setZoom(newZoom);
    }

    function handleMiddleMouseDown(event: MouseEvent) {
      if (event.button !== MIDDLE_BUTTON) {
        return;
      }
      event.preventDefault();

      const startMouseX = event.clientX;
      const startMouseY = event.clientY;
      const { x: startX, y: startY } = panOffsetRef.current;

      setIsPanning(true);

      function onMouseMove(moveEvent: MouseEvent) {
        panTo(
          startX + moveEvent.clientX - startMouseX,
          startY + moveEvent.clientY - startMouseY,
        );
      }

      function onMouseUp() {
        panAbortController.abort();
        setIsPanning(false);
        savePan();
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
  }, [canvasSize, zoom]);

  useKeyMap(
    {
      // In a text field, these keys edit the text
      'Backspace,Delete': (event) =>
        !isTyping(event) &&
        (toolDescriptor.deleteContent ?? deleteSelection)(createListenerData()),
      'CtrlCmd+A': (event) =>
        !isTyping(event) && selectRect({ ...canvasSize, x: 0, y: 0 }),
      'CtrlCmd+S': saveImage,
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
      <div className={classes.paint}>
        <Toolbar
          canRedo={undoRedoState.redoStack.length > 0}
          canUndo={undoRedoState.undoStack.length > 0}
          onClear={clearCanvas}
          onEnlarge={enlarge}
          onOpenImage={openImage}
          onRedo={redo}
          onResetZoom={resetZoom}
          onSaveImage={saveImage}
          onSetTool={setTool}
          onUndo={undo}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          tool={currentTool}
          zoom={zoom}
        />

        <div className={cn(classes.viewport, viewportCursor)} ref={viewportRef}>
          <div
            className={classes.viewportInner}
            ref={viewportInnerRef}
            style={{
              height: canvasSize.height * zoom,
              transform: panOffsetStyle,
              width: canvasSize.width * zoom,
            }}
          >
            <canvas
              className={cn(classes.canvasLayer, classes.mainCanvas)}
              height={canvasSize.height}
              onContextMenu={(event) => event.preventDefault()}
              onMouseDown={onMouseDown}
              ref={mainRef}
              width={canvasSize.width}
            />
            <canvas
              className={cn(classes.canvasLayer, classes.overlayCanvas)}
              height={canvasSize.height}
              ref={overlayRef}
              width={canvasSize.width}
            />
            <SelectionOutline
              {...canvasSize}
              onMouseDown={
                toolDescriptor.dragsSelection ? onMouseDown : undefined
              }
            />
            {isWand && (
              <ObjectPoints
                {...canvasSize}
                onRemove={(point) => removePoint(point, createListenerData())}
              />
            )}
          </div>
        </div>
        <Palette status={status}>
          {(isWand || isUsingModels) && (
            <ObjectPanel
              isWand={isWand}
              onBlur={() => blurBackground(createListenerData())}
              onCutOut={() => cutOut(createListenerData())}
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
      </div>
    </Window>
  );
};

export default Paint;
