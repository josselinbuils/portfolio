import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type ObjectPoint, useObjectStore } from '../../useObjectStore';
import classes from './ObjectPoints.module.css';

export type ObjectPointsProps = {
  height: number;
  onRemove: (point: ObjectPoint) => void;
  width: number;
};

/** Buttons for the keyboard only, the mouse goes through to the tool. */
export const ObjectPoints: FunctionComponent<ObjectPointsProps> = ({
  height,
  onRemove,
  width,
}) => {
  const points = useObjectStore((state) => state.points);

  return (
    <>
      {points.map((point, index) => (
        <button
          aria-label={`Remove point ${index + 1}`}
          className={cn(classes.point, { [classes.out]: !point.label })}
          key={`${point.x},${point.y}`}
          onClick={() => onRemove(point)}
          style={{
            left: `${(point.x / width) * 100}%`,
            top: `${(point.y / height) * 100}%`,
          }}
          type="button"
        />
      ))}
    </>
  );
};
