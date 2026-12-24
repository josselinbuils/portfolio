import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

import { MouseButton } from '@/platform/constants';
import { useElementSize } from '@/platform/hooks/useElementSize';

import { ZOOM_MAX, ZOOM_MIN } from '../../constants';
import { type MouseTool } from '../../interfaces/MouseTool';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { type Viewport } from '../../models/Viewport';
import { getSlices, moveToSlice } from '../../utils/slices';
import { startTool, type ToolStarter } from '../../utils/startTool';
import { type Renderer } from './renderers/Renderer';
import classes from './ViewportElement.module.css';

const PIXELS_PER_WHEEL_LINE = 20;
const STATS_REFRESH_DELAY = 500;
const WHEEL_PIXELS_PER_SLICE = 50;
const WHEEL_ZOOM_SENSIBILITY = 0.002;

export type ViewportElementProps = {
  className?: string;
  onError: (message: string) => void;
  onStatsUpdate?: (stats: ViewportStats) => void;
  tools?: (MouseTool | ToolStarter)[]; // Indexed by mouse button
  viewport: Viewport;
};

export const ViewportElement: FunctionComponent<ViewportElementProps> = ({
  className,
  onError,
  onStatsUpdate,
  tools,
  viewport,
}) => {
  const jsCanvasElementRef = useRef<HTMLCanvasElement>(null);
  const wheelDeltaRef = useRef(0);
  const webGLCanvasElementRef = useRef<HTMLCanvasElement>(null);
  const canvasElementRef =
    viewport.rendererType === 'JavaScript'
      ? jsCanvasElementRef
      : webGLCanvasElementRef;
  const [viewportWidth, viewportHeight] = useElementSize(canvasElementRef);
  const isVisible = viewportHeight > 0 && viewportWidth > 0;

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const canvasElement = canvasElementRef.current as HTMLCanvasElement;
    let isActive = true;
    let renderer: Renderer | undefined;
    let frameDurations: number[] = [];
    let renderDurations: number[] = [];
    let lastTime = 0;
    let requestID: number;

    getViewportRenderer(viewport)
      .then(async (ViewportRenderer) => {
        const newRenderer = new ViewportRenderer(canvasElement);
        await newRenderer.init?.(viewport);

        if (isActive) {
          renderer = newRenderer;
        } else {
          newRenderer.destroy?.();
        }
      })
      .catch((error: unknown) => {
        onError(`Unable to instantiate ${viewport.rendererType} renderer.`);
        console.error(error);
      });

    const render = async () => {
      if (canvasElementRef.current && renderer && viewport.isDirty()) {
        const t = performance.now();

        try {
          await renderer.render(viewport);
          viewport.makeClean();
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
  }, [canvasElementRef, isVisible, onError, onStatsUpdate, viewport]);

  useLayoutEffect(() => {
    // oxlint-disable-next-line react-hooks/immutability
    viewport.height = viewportHeight;
    viewport.width = viewportWidth;
  }, [viewport, viewportHeight, viewportWidth]);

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

    void startTool(downEvent, viewport, tool);
  };

  const wheelListener = (event: WheelEvent) => {
    event.preventDefault();

    const { deltaMode, deltaY } = event;
    const isLineMode = deltaMode === WheelEvent.DOM_DELTA_LINE;
    const delta = deltaY * (isLineMode ? PIXELS_PER_WHEEL_LINE : 1);

    if (viewport.is3D()) {
      const { camera } = viewport;
      const { baseFieldOfView, fieldOfView } = camera;

      // oxlint-disable-next-line react-hooks/immutability
      camera.fieldOfView = Math.min(
        Math.max(
          fieldOfView * Math.exp(delta * WHEEL_ZOOM_SENSIBILITY),
          baseFieldOfView / ZOOM_MAX,
        ),
        baseFieldOfView / ZOOM_MIN,
      );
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
    <div className={cn(classes.viewport, className)}>
      <canvas
        height={viewportHeight}
        key={viewport.rendererType}
        onContextMenu={() => false}
        onPointerDown={pointerDownListener}
        onWheel={tools && wheelListener}
        ref={canvasElementRef}
        width={viewportWidth}
      />
    </div>
  );
};

async function getViewportRenderer(
  viewport: Viewport,
): Promise<new (canvas: HTMLCanvasElement) => Renderer> {
  switch (viewport.rendererType) {
    case 'JavaScript':
      if (viewport.viewType === 'native') {
        return (await import('./renderers/js/JSFrameRenderer')).JSFrameRenderer;
      }
      return (await import('./renderers/js/JSVolumeRenderer')).JSVolumeRenderer;

    case 'WebGPU':
      if (viewport.viewType === 'native') {
        return (await import('./renderers/webgpu/WebGPUFrameRenderer'))
          .WebGPUFrameRenderer;
      }
      return (await import('./renderers/webgpu/WebGPUVolumeRenderer'))
        .WebGPUVolumeRenderer;

    default:
      throw new Error('Unknown renderer type');
  }
}
