import { Fragment, type FunctionComponent } from 'preact';

import { type Point3 } from '../../../../../../../types/Feature';
import { formatMeasure } from '../../../../../../../utils/formatMeasure';
import { type Scene3D } from '../../../../../../Viewport/helpers/Scene3D';
import { useCameraMoves } from '../../../../../../Viewport/hooks/useCameraMoves';
import { getSizeLines } from '../helpers/getSizeLines';
import classes from '../PartView.module.css';

export type PartSizesProps = { scene: Scene3D; size: Point3 };

/** Follow the part when it turns. */
export const PartSizes: FunctionComponent<PartSizesProps> = ({
  scene,
  size,
}) => {
  useCameraMoves(scene);

  return (
    <svg aria-hidden="true" className={classes.sizes}>
      {getSizeLines(size, (point) => scene.projectPoint(point)).map(
        ({ ends, from, label: [x, y], value }, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- two sizes can be the same
          <Fragment key={index}>
            {ends.map((end, side) => (
              // oxlint-disable-next-line react/no-array-index-key -- the ends have no identity
              <path d={`M${[from[side], end].join('L')}`} key={side} />
            ))}
            <path className={classes.line} d={`M${ends.join('L')}`} />
            <text x={x} y={y}>
              {formatMeasure(value)}
            </text>
          </Fragment>
        ),
      )}
    </svg>
  );
};
