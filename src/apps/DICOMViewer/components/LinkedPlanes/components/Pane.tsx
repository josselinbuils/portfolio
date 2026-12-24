import { faExpandAlt } from '@fortawesome/free-solid-svg-icons/faExpandAlt';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { VIEW_TYPE_LABELS } from '../../../constants';
import { useViewportUpdates } from '../../../hooks/useViewportUpdates';
import { type Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { getDefaultTool } from '../../../utils/getDefaultTool';
import { V } from '../../../utils/math/Vector';
import { getSlices, moveToPosition } from '../../../utils/slices';
import { type ToolStarter } from '../../../utils/startTool';
import { DepthSlider } from '../../DepthSlider';
import { ViewportElement } from '../../ViewportElement/ViewportElement';
import classes from '../LinkedPlanes.module.css';
import { PlaneLine } from './PlaneLine';

export type PaneProps = {
  onEnlarge: (() => void) | undefined;
  onError: (message: string) => void;
  planes: Viewport[];
  viewport: Viewport;
};

export const Pane: FunctionComponent<PaneProps> = ({
  onEnlarge,
  onError,
  planes,
  viewport,
}) => {
  useViewportUpdates(viewport);

  const label = VIEW_TYPE_LABELS[viewport.viewType];
  const otherPlanes = planes.includes(viewport)
    ? planes.filter((plane) => plane !== viewport)
    : [];

  const movePlanes: ToolStarter = (_, downEvent) => {
    const canvas = downEvent.target as HTMLElement;
    const { left, top } = canvas.getBoundingClientRect();

    const moveListener = ({ clientX, clientY }: MouseEvent) => {
      const point = changePointSpace(
        [clientX - left, clientY - top, 0],
        viewport,
        viewport.dataset,
      );
      for (const plane of otherPlanes) {
        moveToPosition(plane, V(point).dot(plane.camera.getDirection()));
      }
    };
    moveListener(downEvent);

    return moveListener;
  };

  return (
    <section
      aria-label={label}
      className={cn(classes.pane, classes[viewport.viewType], {
        [classes.main]: onEnlarge === undefined,
        [classes.plane]: otherPlanes.length > 0,
      })}
    >
      <ViewportElement
        onError={onError}
        tools={[
          otherPlanes.length > 0 ? movePlanes : getDefaultTool(viewport),
          'pan',
          'zoom',
        ]}
        viewport={viewport}
      />
      {otherPlanes.map((plane) => (
        <PlaneLine key={plane.viewType} plane={plane} viewport={viewport} />
      ))}
      {!onEnlarge && (
        <DepthSlider className={classes.depth} viewport={viewport} />
      )}
      <header>
        <h2>{label}</h2>
        {!viewport.is3D() && (
          <span className={classes.slice}>
            slice {getSlices(viewport).index + 1}
          </span>
        )}
        {onEnlarge && (
          <button
            aria-label={`Enlarge ${label}`}
            onClick={onEnlarge}
            type="button"
          >
            <FontAwesomeIcon icon={faExpandAlt} />
          </button>
        )}
      </header>
    </section>
  );
};
