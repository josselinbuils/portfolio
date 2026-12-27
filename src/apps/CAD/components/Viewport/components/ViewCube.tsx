import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { type Point3 } from '../../../types/Feature';
import { getPlaneAxes } from '../../../utils/plane';
import { type Scene3D } from '../helpers/Scene3D';
import classes from './ViewCube.module.css';

const HALF_SIZE_PX = 32;

const FACES: { label: string; normal: Point3 }[] = [
  { label: 'Top', normal: [0, 0, 1] },
  { label: 'Front', normal: [0, -1, 0] },
  { label: 'Right', normal: [1, 0, 0] },
  { label: 'Back', normal: [0, 1, 0] },
  { label: 'Left', normal: [-1, 0, 0] },
  { label: 'Bottom', normal: [0, 0, -1] },
];

/** Shows the orientation of the camera, and turns it when a face is clicked. */
export const ViewCube: FunctionComponent<{ scene: Scene3D }> = ({ scene }) => {
  const cubeRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      scene.subscribe(() => {
        if (cubeRef.current) {
          cubeRef.current.style.transform = scene.getCubeTransform();
        }
      }),
    [scene],
  );

  return (
    <div className={classes.viewCube}>
      <div className={classes.cube} ref={cubeRef}>
        {FACES.map(({ label, normal }) => (
          <button
            className={classes.face}
            key={label}
            onClick={() => scene.fit(normal)}
            style={{ transform: getFaceTransform(normal) }}
            title={`${label} view`}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

/** The vertical axis of CSS points down. */
function getFaceTransform(normal: Point3): string {
  const { x, y } = getPlaneAxes({ normal });

  return `matrix3d(${[...x, 0, ...y.map((value) => -value), 0, ...normal, 0, ...normal.map((value) => value * HALF_SIZE_PX), 1].join(',')})`;
}
