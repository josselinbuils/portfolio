import cn from 'classnames';
import { type FunctionComponent } from 'preact';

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

/** Measured points and distances. */
export const MeasureOverlay: FunctionComponent<MeasureOverlayProps> = ({
  distances,
  hovered,
  items,
  scene,
}) => {
  useCameraMoves(scene);

  const lines = distances
    .filter(({ value }) => value > 0)
    .map(({ from, kind, to, value }) => ({
      ends: [scene.projectPoint(from), scene.projectPoint(to)],
      kind,
      value,
    }));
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
        {lines.map(({ ends, kind }) => (
          <path
            className={classes.measure}
            d={`M${ends.join('L')}`}
            key={kind}
          />
        ))}
        {[
          ...lines.flatMap(({ ends }) =>
            ends.map((position) => ({ isHovered: false, position })),
          ),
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
      {lines.map(({ ends: [[startX, startY], [endX, endY]], kind, value }) => (
        <span
          className={cn(classes.value, classes.passive)}
          key={kind}
          style={{
            transform: `translate(${(startX + endX) / 2}px, ${(startY + endY) / 2}px) translate(-50%, -50%)`,
          }}
        >
          {formatMeasure(value)}
        </span>
      ))}
    </>
  );
};
