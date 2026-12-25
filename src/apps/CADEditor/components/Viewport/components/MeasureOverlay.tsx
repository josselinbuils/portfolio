import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { DISTANCE_LABELS } from '../../../constants';
import {
  type MeasuredDistance,
  type MeasuredItem,
} from '../../../types/Measure';
import { formatMeasure } from '../../../utils/formatMeasure';
import { type PickResult, type Scene3D } from '../helpers/Scene3D';
import { useCameraMoves } from '../hooks/useCameraMoves';
import classes from './SketchOverlay.module.css';

export type MeasureOverlayProps = {
  distances: MeasuredDistance[];
  hovered: PickResult | undefined;
  items: MeasuredItem[];
  scene: Scene3D;
};

/** Measured points, with the distance between them. */
export const MeasureOverlay: FunctionComponent<MeasureOverlayProps> = ({
  distances,
  hovered,
  items,
  scene,
}) => {
  useCameraMoves(scene);

  // Several lines would hide each other, the panel gives the other distances
  const distance = distances.at(0);
  const ends =
    distance && distance.value > 0
      ? [distance.from, distance.to].map((point) => scene.projectPoint(point))
      : [];
  const points = [
    ...items.map((item) => ({ isHovered: false, item })),
    ...(hovered ? [{ isHovered: true, item: hovered }] : []),
  ].flatMap(({ isHovered, item }) =>
    item.kind === 'point'
      ? [{ isHovered, position: scene.projectPoint(item.point) }]
      : [],
  );

  return (
    <>
      <svg aria-hidden="true" className={classes.drawing}>
        {ends.length > 0 && (
          <path className={classes.measure} d={`M${ends.join('L')}`} />
        )}
        {[
          ...ends.map((position) => ({ isHovered: false, position })),
          ...points,
        ].map(({ isHovered, position: [x, y] }, index) => (
          <circle
            className={isHovered ? classes.hovered : classes.selected}
            cx={x}
            cy={y}
            // oxlint-disable-next-line react/no-array-index-key -- the points have no identity
            key={index}
            r={isHovered ? 5 : 3.5}
          />
        ))}
      </svg>
      {distance && ends.length > 0 && (
        <span
          className={cn(classes.value, classes.passive)}
          style={{
            transform: `translate(${(ends[0][0] + ends[1][0]) / 2}px, ${(ends[0][1] + ends[1][1]) / 2}px) translate(-50%, -50%)`,
          }}
        >
          {formatMeasure(distance.value)}
          {distance.kind !== 'shortest' &&
            ` ${DISTANCE_LABELS[distance.kind].toLowerCase()}`}
        </span>
      )}
    </>
  );
};
