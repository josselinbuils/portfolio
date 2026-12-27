import cn from 'classnames';
import { type FunctionComponent, type TargetedWheelEvent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { usePinch } from '@/apps/shared/hooks/usePinch';
import { MouseButton } from '@/platform/constants';
import { useElementSize } from '@/platform/hooks/useElementSize';

import { type MouseTool } from '../../interfaces/MouseTool';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { type Viewport } from '../../models/Viewport';
import { getSlices, moveToSlice } from '../../utils/slices';
import { startTool, type ToolStarter } from '../../utils/startTool';
import { ProgressRing } from '../ProgressRing';
import { zoomImage } from './helpers/zoomImage';
import { type Renderer } from './renderers/Renderer';
import { onDeviceLost } from './renderers/webgpu/utils/sharedResources';
import classes from './ViewportElement.module.css';

/** A notch of a wheel is a lot more than a step of a pinch. */
const PINCH_DELTA_MAX = 30;
const PINCH_ZOOM_SENSIBILITY = 0.01;
const PIXELS_PER_WHEEL_LINE = 20;
const STATS_REFRESH_DELAY = 500;
const WHEEL_PIXELS_PER_SLICE = 50;
const WHEEL_ZOOM_SENSIBILITY = 0.002;

export type ViewportElementProps = {
  className?: string;
  /** All those that the tools change, the viewport by default. */
  linkedViewports?: Viewport[];
  onError: (message: string) => void;
  onStatsUpdate?: (stats: ViewportStats) => void;
  tools?: (MouseTool | ToolStarter)[]; // Indexed by mouse button
  viewport: Viewport;
};

type RendererClass = new (canvas: HTMLCanvasElement) => Renderer;

export const ViewportElement: FunctionComponent<ViewportElementProps> = ({
  children,
  className,
  linkedViewports,
  onError,
  onStatsUpdate,
  tools,
  viewport,
}) => {
  const canvasElementRef = useRef<HTMLCanvasElement>(null);
  const elementRef = useRef<HTMLDivElement>(null);
  const wheelDeltaRef = useRef(0);
  const [deviceLossCount, setDeviceLossCount] = useState(0);
  const [pixelRatio, setPixelRatio] = useState(window.devicePixelRatio);
  const [viewportWidth, viewportHeight] = useElementSize(canvasElementRef);
  // The renderer is kept while the window is minimized
  const [isStarted, setIsStarted] = useState(false);
  const [progress, setProgress] = useState<number>();

  usePinch(elementRef, ({ factor, from, to }) => {
    const { left, top } = elementRef.current!.getBoundingClientRect();
    const [start, end] = [from, to].map(({ x, y }) => [x - left, y - top]);

    zoomImage(viewport, factor, start, end);
  });

  if (!isStarted && viewportHeight > 0 && viewportWidth > 0) {
    setIsStarted(true);
  }

  useEffect(() => {
    if (!isStarted) {
      return;
    }
    const canvasElement = canvasElementRef.current as HTMLCanvasElement;
    let isActive = true;
    let isBlank = true;
    let renderer: Renderer | undefined;
    let frameDurations: number[] = [];
    let renderDurations: number[] = [];
    let lastTime = 0;
    let requestID: number;

    const startRenderer = async (ViewportRenderer: RendererClass) => {
      const newRenderer = new ViewportRenderer(canvasElement);

      try {
        await newRenderer.init?.(viewport, (newProgress) => {
          if (isActive) {
            setProgress(newProgress);
          }
        });
      } catch (error) {
        newRenderer.destroy?.();
        throw error;
      }

      if (isActive) {
        renderer = newRenderer;
        setProgress(undefined);
      } else {
        newRenderer.destroy?.();
      }
    };

    getViewportRenderer(viewport)
      .then(async (ViewportRenderer) => {
        // Another renderer may use the canvas since then
        if (isActive) {
          await startRenderer(ViewportRenderer);
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          onError('Unable to start the renderer.');
          console.error(error);
        }
      });

    const render = async () => {
      // Changes with the zoom of the browser, and with the screen of the window
      setPixelRatio(window.devicePixelRatio);

      if (
        canvasElementRef.current &&
        renderer &&
        (isBlank || viewport.isDirty() || renderer.isConverging) &&
        viewport.height > 0 &&
        viewport.width > 0
      ) {
        const t = performance.now();

        try {
          // Before the rendering, not to miss what changes meanwhile
          viewport.makeClean();
          await renderer.render(viewport);
          isBlank = false;
          renderDurations.push(performance.now() - t);

          if (lastTime > 0) {
            frameDurations.push(t - lastTime);
          }
          lastTime = t;
        } catch (error) {
          if (isActive) {
            onError('Unable to render viewport');
            console.error(error);
          }
          return;
        }
      }

      if (isActive) {
        requestID = window.requestAnimationFrame(() => void render());
      }
    };

    const statsInterval = window.setInterval(() => {
      let fps: number;
      let meanRenderDuration: number;

      if (frameDurations.length > 1) {
        const meanFrameDuration =
          frameDurations.reduce((sum, d) => sum + d, 0) / frameDurations.length;
        fps = Math.round(1000 / meanFrameDuration);
        frameDurations = [];
      } else {
        fps = 0;
      }

      if (renderDurations.length > 0) {
        meanRenderDuration =
          renderDurations.reduce((sum, d) => sum + d, 0) /
          renderDurations.length;
        renderDurations = [];
      } else {
        meanRenderDuration = 0;
      }

      const stats: { fps: number; meanRenderDuration?: number } = { fps };

      if (meanRenderDuration !== 0) {
        stats.meanRenderDuration = meanRenderDuration;
      }

      onStatsUpdate?.(stats);
    }, STATS_REFRESH_DELAY);

    void render();

    return () => {
      isActive = false;
      cancelAnimationFrame(requestID);
      clearInterval(statsInterval);
      renderer?.destroy?.();
    };
  }, [
    canvasElementRef,
    deviceLossCount,
    isStarted,
    onError,
    onStatsUpdate,
    viewport,
  ]);

  // Starts the renderer again
  useEffect(
    () =>
      onDeviceLost.subscribe((dataset) => {
        if (dataset === viewport.dataset) {
          setDeviceLossCount((count) => count + 1);
        }
      }),
    [viewport],
  );

  useLayoutEffect(() => {
    // oxlint-disable-next-line react-hooks/immutability
    viewport.height = viewportHeight;
    viewport.pixelRatio = pixelRatio;
    viewport.width = viewportWidth;
  }, [pixelRatio, viewport, viewportHeight, viewportWidth]);

  const pointerDownListener = (downEvent: PointerEvent) => {
    const tool = tools?.[downEvent.button];

    if (tool === undefined) {
      return;
    }

    if (downEvent.button === MouseButton.Right) {
      const contextMenuListener = (event: MouseEvent) => {
        event.preventDefault();
        window.removeEventListener('contextmenu', contextMenuListener);
      };
      window.addEventListener('contextmenu', contextMenuListener);
    }

    startTool(downEvent, viewport, tool, linkedViewports);
  };

  const wheelListener = (event: TargetedWheelEvent<HTMLElement>) => {
    event.preventDefault();

    const { clientX, clientY, currentTarget, deltaMode, deltaY } = event;
    const isLineMode = deltaMode === WheelEvent.DOM_DELTA_LINE;
    const delta = deltaY * (isLineMode ? PIXELS_PER_WHEEL_LINE : 1);

    // Also what the browsers send for the pinch of a touchpad
    if (event.ctrlKey || event.metaKey) {
      const { left, top } = currentTarget.getBoundingClientRect();
      const pinchDelta = Math.min(
        Math.max(delta, -PINCH_DELTA_MAX),
        PINCH_DELTA_MAX,
      );
      zoomImage(viewport, Math.exp(-pinchDelta * PINCH_ZOOM_SENSIBILITY), [
        clientX - left,
        clientY - top,
      ]);
      return;
    }

    if (viewport.is3D()) {
      zoomImage(viewport, Math.exp(-delta * WHEEL_ZOOM_SENSIBILITY), [
        viewport.width / 2,
        viewport.height / 2,
      ]);
      return;
    }

    wheelDeltaRef.current += delta;
    const steps = Math.trunc(wheelDeltaRef.current / WHEEL_PIXELS_PER_SLICE);

    if (steps !== 0) {
      wheelDeltaRef.current -= steps * WHEEL_PIXELS_PER_SLICE;
      moveToSlice(viewport, getSlices(viewport).index + steps);
    }
  };

  return (
    <div
      className={cn(classes.viewport, className)}
      onWheel={tools && wheelListener}
      ref={elementRef}
    >
      <canvas
        height={Math.round(viewportHeight * pixelRatio)}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={pointerDownListener}
        ref={canvasElementRef}
        width={Math.round(viewportWidth * pixelRatio)}
      />
      {tools && progress !== undefined && (
        <ProgressRing className={classes.progressRing} progress={progress} />
      )}
      {children}
    </div>
  );
};

async function getViewportRenderer(viewport: Viewport): Promise<RendererClass> {
  if (viewport.viewType === 'native') {
    return (await import('./renderers/webgpu/WebGPUFrameRenderer'))
      .WebGPUFrameRenderer;
  }
  if (viewport.is3D()) {
    return (await import('./renderers/webgpu/volume/WebGPUVolumeRenderer'))
      .WebGPUVolumeRenderer;
  }
  return (await import('./renderers/webgpu/WebGPUPlaneRenderer'))
    .WebGPUPlaneRenderer;
}
