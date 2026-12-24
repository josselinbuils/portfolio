import { type FunctionComponent } from 'preact';
import { useEffect, useReducer } from 'preact/hooks';

import { type SketchShape } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { type Scene3D } from '../helpers/Scene3D';
import { getLabels } from '../helpers/sketchShapes';
import classes from './SketchLabels.module.css';

export type SketchLabelsProps = {
  plane: Plane;
  scene: Scene3D;
  shapes: SketchShape[];
};

export const SketchLabels: FunctionComponent<SketchLabelsProps> = ({
  plane,
  scene,
  shapes,
}) => {
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  useEffect(() => scene.subscribe(() => refresh(undefined)), [scene]);

  return shapes.flatMap(getLabels).map(({ offset, point, text }, index) => {
    const [x, y] = scene.project(plane, point);

    return (
      <span
        className={classes.label}
        // oxlint-disable-next-line react/no-array-index-key -- the labels have no identity
        key={index}
        style={{
          transform: `translate(${x + offset[0]}px, ${y + offset[1]}px) translate(-50%, -50%)`,
        }}
      >
        {text}
      </span>
    );
  });
};
