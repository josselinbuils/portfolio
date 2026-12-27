import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { type Point } from '../../../types/Geometry';
import { drawStrokes } from '../helpers/createSignature';
import classes from '../SignatureDialog.module.css';

export type SignaturePadProps = {
  color: string;
  onChange: (strokes: Point[][]) => void;
  strokes: Point[][];
};

export const SignaturePad: FunctionComponent<SignaturePadProps> = ({
  color,
  onChange,
  strokes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stroke, setStroke] = useState<Point[]>();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');

    if (!canvas || !context) {
      return;
    }
    canvas.height = canvas.clientHeight * devicePixelRatio;
    canvas.width = canvas.clientWidth * devicePixelRatio;
    context.scale(devicePixelRatio, devicePixelRatio);
    drawStrokes(context, stroke ? [...strokes, stroke] : strokes, color);
  }, [color, stroke, strokes]);

  function addPoints(event: PointerEvent, points: Point[]): void {
    const { left, top } = event.currentTarget
      ? (event.currentTarget as Element).getBoundingClientRect()
      : { left: 0, top: 0 };
    const events = event.getCoalescedEvents();

    setStroke([
      ...points,
      ...(events.length > 0 ? events : [event]).map(({ clientX, clientY }) => ({
        x: clientX - left,
        y: clientY - top,
      })),
    ]);
  }

  return (
    <canvas
      aria-label="Draw your signature here"
      className={classes.pad}
      onLostPointerCapture={() => {
        if (stroke) {
          onChange([...strokes, stroke]);
          setStroke(undefined);
        }
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        addPoints(event, []);
      }}
      onPointerMove={(event) => {
        if (stroke) {
          addPoints(event, stroke);
        }
      }}
      ref={canvasRef}
      role="img"
    />
  );
};
