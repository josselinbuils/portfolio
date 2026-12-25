import { type FunctionComponent } from 'preact';
import { useEffect, useReducer } from 'preact/hooks';

import {
  type Point2,
  type RevolveAxis,
  type SketchShape,
} from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import {
  getEnds,
  getEntities,
  getEntityType,
  getPoints,
} from '../../../utils/sketchEntities';
import { type Scene3D } from '../helpers/Scene3D';
import classes from './AxisPicker.module.css';

/** How far the axes of the sketch go beyond its shapes. */
const MARGIN_RATIO = 1.4;

export type AxisPickerProps = {
  onPick: (axis: RevolveAxis) => void;
  plane: Plane;
  scene: Scene3D;
  shapes: SketchShape[];
};

/** The axes and the lines of a sketch, to click one of them. */
export const AxisPicker: FunctionComponent<AxisPickerProps> = ({
  onPick,
  plane,
  scene,
  shapes,
}) => {
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  useEffect(() => scene.subscribe(() => refresh(undefined)), [scene]);

  const reach =
    MARGIN_RATIO *
    Math.max(...shapes.flatMap(getPoints).flat().map(Math.abs), 10);
  const axes: { axis: RevolveAxis; ends: [Point2, Point2]; label: string }[] = [
    {
      axis: 'horizontal',
      ends: [
        [-reach, 0],
        [reach, 0],
      ],
      label: 'Horizontal axis',
    },
    {
      axis: 'vertical',
      ends: [
        [0, -reach],
        [0, reach],
      ],
      label: 'Vertical axis',
    },
    ...shapes
      .flatMap(getEntities)
      .filter(
        (entity) =>
          entity.kind === 'edge' && getEntityType(shapes, entity) === 'line',
      )
      .map((entity) => ({
        axis: entity,
        ends: getEnds(shapes, entity),
        label: 'Line of the sketch',
      })),
  ];

  return (
    <>
      {axes.map(({ axis, ends, label }) => {
        const [[startX, startY], [endX, endY]] = ends.map((point) =>
          scene.project(plane, point),
        );
        const angle = Math.atan2(endY - startY, endX - startX);

        return (
          <button
            aria-label={label}
            className={classes.axis}
            key={JSON.stringify(axis)}
            onClick={() => onPick(axis)}
            style={{
              transform: `translate(${startX}px, ${startY}px) rotate(${angle}rad)`,
              width: `${Math.hypot(endX - startX, endY - startY)}px`,
            }}
            title={label}
            type="button"
          />
        );
      })}
    </>
  );
};
