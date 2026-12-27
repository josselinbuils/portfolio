import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { MouseButton } from '@/platform/constants';

import { VIEW_TYPE_LABELS } from '../../../constants';
import { type Viewport } from '../../../models/Viewport';
import { startTool } from '../../../utils/startTool';
import {
  getCrossing,
  getHandles,
  getPlaneLine,
  type PlaneLine,
  turnPlane,
} from '../helpers/planes';
import { createTurnTool } from '../helpers/planeTools';
import classes from '../ReadingRoom.module.css';

const DEGREES_PER_RADIAN = 180 / Math.PI;
const LINE_LENGTH = 10_000; // Reaches the edges of any viewport

export type PlaneLinesProps = {
  panes: Viewport[];
  viewport: Viewport;
};

/** Shows where the other panes cut a plane, with handles to turn the cut. */
export const PlaneLines: FunctionComponent<PlaneLinesProps> = ({
  panes,
  viewport,
}) => {
  if (viewport.height === 0 || viewport.width === 0) {
    return null;
  }

  const [cut, ...planes] = panes;
  const crossing = getCrossing(planes);
  const cutLine = getPlaneLine(viewport, cut, crossing);

  function renderHandles(line: PlaneLine) {
    const [dx, dy] = line.direction;
    const angle = -Math.atan2(dy, dx) * DEGREES_PER_RADIAN;

    return (
      <label className={cn(classes.handles, classes.oblique)}>
        <input
          aria-label={`Angle of the cut on ${VIEW_TYPE_LABELS[viewport.viewType]}`}
          max={90}
          min={-90}
          onInput={(event) =>
            turnPlane(
              cut,
              viewport.camera.getDirection(),
              crossing,
              (angle - event.currentTarget.valueAsNumber) / DEGREES_PER_RADIAN,
            )
          }
          type="range"
          value={Math.round(angle)}
        />
        {getHandles(line, viewport).map(([x, y], index) => (
          <span
            key={index === 0 ? 'left' : 'right'}
            onPointerDown={(event) => {
              if (event.button === MouseButton.Left) {
                startTool(event, viewport, createTurnTool(panes), panes);
              }
            }}
            style={{ left: `${x}px`, top: `${y}px` }}
          />
        ))}
      </label>
    );
  }

  return (
    <>
      <svg aria-hidden="true" className={classes.lines}>
        {[...planes, cut].map((pane) => {
          const line = getPlaneLine(viewport, pane, crossing);

          if (line === undefined) {
            return null;
          }
          const [dx, dy] = line.direction.map((value) => value * LINE_LENGTH);
          const [x, y] = line.point;

          return (
            <line
              className={classes[pane.viewType]}
              key={pane.viewType}
              x1={x - dx}
              x2={x + dx}
              y1={y - dy}
              y2={y + dy}
            />
          );
        })}
      </svg>
      {cutLine && renderHandles(cutLine)}
    </>
  );
};
