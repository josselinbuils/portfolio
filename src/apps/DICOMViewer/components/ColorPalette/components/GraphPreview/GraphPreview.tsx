import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

import { type LUTComponent } from '@/apps/DICOMViewer/interfaces/LUTComponent';
import { applyPolynomialInterpolation } from '@/apps/DICOMViewer/utils/math/applyPolynomialInterpolation';
import { scaleLUTComponents } from '@/apps/DICOMViewer/utils/scaleLUTComponents';
import { useElementSize } from '@/platform/hooks/useElementSize';

import classes from './GraphPreview.module.css';

const BOTTOM_OFFSET = 5;
const LEFT_OFFSET = 5;
const RIGHT_OFFSET = 5;
const TOP_OFFSET = 5;
const GRAPH_LINE_OFFSET = 10;
const GRAB_DISTANCE = 10;
const GRAB_DISTANCE_TOUCH = 25;

export type GraphPreviewProps = {
  activeLUTComponentID: string | undefined;
  className?: string;
  lutComponents: LUTComponent[];
  onLUTComponentDrag: (
    downEvent: PointerEvent,
    previewWidth: number,
    componentId: string,
  ) => void;
};

export const GraphPreview: FunctionComponent<GraphPreviewProps> = ({
  activeLUTComponentID,
  className,
  lutComponents,
  onLUTComponentDrag,
}) => {
  const [hoveredLUTComponentID, setHoveredLUTComponentID] = useState<string>();
  const canvasElementRef = useRef<HTMLCanvasElement>(null);
  const [canvasWidth, canvasHeight] = useElementSize(canvasElementRef);
  const pixelRatio = window.devicePixelRatio;
  const previewWidth =
    canvasWidth - LEFT_OFFSET - GRAPH_LINE_OFFSET - RIGHT_OFFSET;
  const previewHeight =
    canvasHeight - TOP_OFFSET - GRAPH_LINE_OFFSET - BOTTOM_OFFSET;

  useLayoutEffect(() => {
    const canvasElement = canvasElementRef.current as HTMLCanvasElement;
    const context = canvasElement.getContext('2d');

    function getX(x: number): number {
      return x + LEFT_OFFSET;
    }

    function getY(y: number): number {
      return y + GRAPH_LINE_OFFSET + TOP_OFFSET;
    }

    function drawLine(
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      color = 'lightgrey',
      active = false,
    ): void {
      if (context === null) {
        return;
      }
      context.beginPath();
      context.moveTo(getX(x0), getY(y0));
      context.lineTo(getX(x1), getY(y1));
      context.lineWidth = active ? 3 : 2;
      context.strokeStyle = color;
      context.stroke();
    }

    if (context !== null) {
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, canvasWidth, canvasHeight);

      scaleLUTComponents(lutComponents, previewWidth).forEach(
        ({ color, end, id, start }) => {
          const previewStart = Math.max(start, 0);
          const previewEnd = Math.min(end, previewWidth);
          let lastY = previewHeight;

          for (let x = previewStart; x <= previewEnd; x++) {
            const y =
              previewHeight -
              applyPolynomialInterpolation(start, end, previewHeight, x);

            if (x > start) {
              drawLine(
                x - 1,
                lastY,
                x,
                y,
                `rgb(${color.join(',')})`,
                id === hoveredLUTComponentID || id === activeLUTComponentID,
              );
            }
            lastY = y;
          }
        },
      );

      drawLine(-1, -GRAPH_LINE_OFFSET, -1, previewHeight + 1);

      context.beginPath();
      context.moveTo(getX(-1), getY(-GRAPH_LINE_OFFSET - 3));
      context.lineTo(getX(-4), getY(-GRAPH_LINE_OFFSET + 1));
      context.lineTo(getX(2), getY(-GRAPH_LINE_OFFSET + 1));
      context.closePath();
      context.fillStyle = 'lightgrey';
      context.fill();

      drawLine(
        -1,
        previewHeight + 1,
        previewWidth + GRAPH_LINE_OFFSET,
        previewHeight + 1,
      );

      context.beginPath();
      context.moveTo(
        getX(previewWidth + GRAPH_LINE_OFFSET + 3),
        getY(previewHeight + 1),
      );
      context.lineTo(
        getX(previewWidth + GRAPH_LINE_OFFSET - 1),
        getY(previewHeight - 2),
      );
      context.lineTo(
        getX(previewWidth + GRAPH_LINE_OFFSET - 1),
        getY(previewHeight + 4),
      );
      context.closePath();
      context.fillStyle = 'lightgrey';
      context.fill();
    }
  }, [
    activeLUTComponentID,
    canvasHeight,
    canvasWidth,
    hoveredLUTComponentID,
    lutComponents,
    pixelRatio,
    previewHeight,
    previewWidth,
  ]);

  function getCloseLUTComponent({
    offsetX,
    offsetY,
    pointerType,
  }: PointerEvent): LUTComponent | undefined {
    const distance =
      pointerType === 'touch' ? GRAB_DISTANCE_TOUCH : GRAB_DISTANCE;
    const downX = offsetX - LEFT_OFFSET - 1;
    const downY = canvasHeight - offsetY - BOTTOM_OFFSET;

    return scaleLUTComponents(lutComponents, previewWidth)
      .filter(({ end, start }) => downX >= start && downX <= end)
      .find(({ end, start }) => {
        const y = applyPolynomialInterpolation(
          start,
          end,
          previewHeight,
          downX,
        );
        return Math.abs(downY - y) < distance;
      });
  }

  function handlePointerDown(downEvent: PointerEvent): void {
    const closeLUTComponent = getCloseLUTComponent(downEvent);

    if (closeLUTComponent !== undefined) {
      onLUTComponentDrag(downEvent, previewWidth, closeLUTComponent.id);
    }
  }

  function handlePointerMove(moveEvent: PointerEvent): void {
    const closeLUTComponent = getCloseLUTComponent(moveEvent);

    if (closeLUTComponent !== undefined) {
      setHoveredLUTComponentID(closeLUTComponent.id);
    } else if (hoveredLUTComponentID !== undefined) {
      setHoveredLUTComponentID(undefined);
    }
  }

  return (
    <canvas
      className={cn(
        classes.preview,
        {
          [classes.withActiveComponent]:
            hoveredLUTComponentID || activeLUTComponentID,
        },
        className,
      )}
      height={Math.round(canvasHeight * pixelRatio)}
      onPointerDown={handlePointerDown}
      onPointerLeave={() => setHoveredLUTComponentID(undefined)}
      onPointerMove={handlePointerMove}
      ref={canvasElementRef}
      width={Math.round(canvasWidth * pixelRatio)}
    />
  );
};
