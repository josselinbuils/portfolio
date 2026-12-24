import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { useViewportUpdates } from '../../../hooks/useViewportUpdates';
import { type Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { V } from '../../../utils/math/Vector';
import classes from '../LinkedPlanes.module.css';

export type PlaneLineProps = {
  plane: Viewport;
  viewport: Viewport;
};

/** Shows where another plane cuts the viewport. */
export const PlaneLine: FunctionComponent<PlaneLineProps> = ({
  plane,
  viewport,
}) => {
  useViewportUpdates(plane);

  if (viewport.width === 0 || viewport.height === 0) {
    return null;
  }

  const { camera, dataset } = viewport;
  const [x, y] = changePointSpace(plane.camera.lookPoint, dataset, viewport);
  const isVertical =
    Math.abs(V(camera.getWorldBasis()[0]).dot(plane.camera.getDirection())) >
    0.5;

  return (
    <span
      aria-hidden="true"
      className={cn(
        isVertical ? classes.verticalLine : classes.horizontalLine,
        classes[plane.viewType],
      )}
      style={
        isVertical
          ? { left: `${Math.round(x)}px` }
          : { top: `${Math.round(y)}px` }
      }
    />
  );
};
