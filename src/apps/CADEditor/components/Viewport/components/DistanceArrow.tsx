import { type FunctionComponent, type TargetedPointerEvent } from 'preact';
import { useEffect, useReducer, useRef } from 'preact/hooks';

import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { type Scene3D } from '../helpers/Scene3D';
import { snapToGrid } from '../helpers/sketchShapes';
import classes from './DistanceArrow.module.css';

/** The arrow is hidden when its axis is almost seen from its end. */
const MIN_VISIBLE_RATIO = 0.1;

export type DistanceArrowProps = {
  axis: Plane;
  distance: number;
  onChange: (distance: number, isFirst: boolean) => void;
  scene: Scene3D;
};

/** Arrow at the end of an extrusion, to drag to change its distance. */
export const DistanceArrow: FunctionComponent<DistanceArrowProps> = ({
  axis: { normal, origin },
  distance,
  onChange,
  scene,
}) => {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  /** The grip is how far beyond the end of the extrusion the arrow is held. */
  const dragRef = useRef({ grip: 0, hasMoved: false });

  useEffect(() => scene.subscribe(() => refresh(undefined)), [scene]);

  const getPosition = (length: number) =>
    scene.projectPoint(
      origin.map((value, index) => value + normal[index] * length) as Point3,
    );
  const [startX, startY] = getPosition(0);
  const [unitX, unitY] = getPosition(1);
  const [x, y] = getPosition(distance);
  // Movement in the viewport of a millimetre along the axis
  const stepX = unitX - startX;
  const stepY = unitY - startY;
  const stepLength = Math.hypot(stepX, stepY);

  if (stepLength * scene.unitsPerPixel < MIN_VISIBLE_RATIO) {
    return null;
  }

  const sign = distance < 0 ? -1 : 1;

  function drag(event: TargetedPointerEvent<HTMLButtonElement>): void {
    const { current } = dragRef;
    const { gridStep } = scene;
    const length = getLength(event);
    // The arrow turns over once the pointer goes through the start of the extrusion
    const newDistance =
      Math.sign(length) *
      Math.max(snapToGrid(Math.abs(length) - current.grip, gridStep), gridStep);

    if (newDistance !== 0 && newDistance !== distance) {
      onChange(newDistance, !current.hasMoved);
      current.hasMoved = true;
    }
  }

  /** Position of the pointer along the axis, in millimetres. */
  function getLength({
    clientX,
    clientY,
    currentTarget,
  }: TargetedPointerEvent<HTMLButtonElement>): number {
    const { left, top } = currentTarget.offsetParent!.getBoundingClientRect();

    return (
      ((clientX - left - startX) * stepX + (clientY - top - startY) * stepY) /
      stepLength ** 2
    );
  }

  const angle = Math.atan2(stepY * sign, stepX * sign);

  return (
    <button
      aria-label="Distance"
      className={classes.arrow}
      // Keeps the focus in the field of the distance
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
          grip: sign * getLength(event) - Math.abs(distance),
          hasMoved: false,
        };
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          drag(event);
        }
      }}
      style={{
        transform: `translate(${x}px, ${y}px) rotate(${angle}rad)`,
      }}
      tabIndex={-1}
      title="Drag to change the distance"
      type="button"
    >
      <svg aria-hidden="true" viewBox="0 0 56 28">
        <path d="M4 14H36" />
        <path d="M34 5L54 14L34 23z" />
      </svg>
    </button>
  );
};
