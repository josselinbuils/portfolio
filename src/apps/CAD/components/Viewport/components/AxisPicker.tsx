import { type FunctionComponent } from 'preact';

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
import { useCameraMoves } from '../hooks/useCameraMoves';
import classes from './AxisPicker.module.css';

/** How far the axes of the sketch go beyond its shapes. */
const MARGIN_RATIO = 1.4;

export type AxisPickerProps = {
  onPick: (axis: RevolveAxis) => void;
  /** Of the sketch of the profile. */
  ownSketchId: string;
  scene: Scene3D;
  sketches: { id: string; plane: Plane; shapes: SketchShape[] }[];
};

/** The axes of a sketch, and the lines of all of them, to click one. */
export const AxisPicker: FunctionComponent<AxisPickerProps> = ({
  onPick,
  ownSketchId,
  scene,
  sketches,
}) => {
  useCameraMoves(scene);

  const axes = sketches.flatMap(({ id, plane, shapes }) =>
    [
      ...(id === ownSketchId ? getSketchAxes(shapes) : []),
      ...shapes
        .flatMap(getEntities)
        .filter(
          (entity) =>
            entity.kind === 'edge' &&
            getEntityType(shapes, entity) === 'line' &&
            // Its frame is only there to change it
            shapes[entity.shape].type !== 'picture',
        )
        .map((entity) => ({
          axis: id === ownSketchId ? entity : { ...entity, sketchId: id },
          ends: getEnds(shapes, entity),
          label: 'Line of the sketch',
        })),
    ].map((axis) => ({ ...axis, plane })),
  );

  return (
    <>
      {axes.map(({ axis, ends, label, plane }) => {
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

function getSketchAxes(
  shapes: SketchShape[],
): { axis: RevolveAxis; ends: [Point2, Point2]; label: string }[] {
  const reach =
    MARGIN_RATIO *
    Math.max(...shapes.flatMap(getPoints).flat().map(Math.abs), 10);

  return [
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
  ];
}
