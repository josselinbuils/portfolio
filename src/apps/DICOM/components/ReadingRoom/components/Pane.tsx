import { faExpandAlt } from '@fortawesome/free-solid-svg-icons/faExpandAlt';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { VIEW_TYPE_LABELS } from '../../../constants';
import { type MouseTool } from '../../../interfaces/MouseTool';
import { type ViewportStats } from '../../../interfaces/ViewportStats';
import { type Viewport } from '../../../models/Viewport';
import { getSlices } from '../../../utils/slices';
import { type ToolStarter } from '../../../utils/startTool';
import { ViewportElement } from '../../ViewportElement/ViewportElement';
import { getTilt } from '../helpers/planes';
import { createMoveTool, createTurnTool } from '../helpers/planeTools';
import { Measures } from './Measures';
import classes from './Pane.module.css';
import { PlaneLines } from './PlaneLines';
import { SliceOverlay } from './SliceOverlay';

export type PaneProps = {
  active: boolean;
  onEnlarge: (() => void) | undefined;
  onError: (message: string) => void;
  onStatsUpdate: ((stats: ViewportStats) => void) | undefined;
  /** All of them: the cut, then the planes linked to it if any. */
  panes: Viewport[];
  tools: MouseTool[];
  viewport: Viewport;
};

export const Pane: FunctionComponent<PaneProps> = ({
  active,
  onEnlarge,
  onError,
  onStatsUpdate,
  panes,
  tools,
  viewport,
}) => {
  const isLinked = panes.length > 1;
  const isMain = onEnlarge === undefined;
  const isPlane = viewport !== panes[0];
  const label = VIEW_TYPE_LABELS[viewport.viewType];
  const planeTools: Partial<Record<MouseTool, ToolStarter>> = {
    paging: createMoveTool(panes),
    rotate: createTurnTool(panes),
  };

  return (
    <section
      aria-label={label}
      className={cn(classes.pane, classes[viewport.viewType], {
        [classes.grouped]: isLinked,
        [classes.main]: isMain,
        [classes.plane]: isPlane,
      })}
    >
      <ViewportElement
        linkedViewports={panes}
        onError={onError}
        onStatsUpdate={onStatsUpdate}
        tools={isPlane ? tools.map((tool) => planeTools[tool] ?? tool) : tools}
        viewport={viewport}
      >
        {!viewport.is3D() && <Measures active={active} viewport={viewport} />}
        {isPlane && <PlaneLines panes={panes} viewport={viewport} />}
        {isMain && !viewport.is3D() && (
          <SliceOverlay hasLetters={!isLinked} viewport={viewport} />
        )}
        {isLinked && (
          <header>
            <h2>{label}</h2>
            <span>
              {isMain && !isPlane
                ? getTilt(viewport.camera)
                : `slice ${getSlices(viewport).index + 1}`}
            </span>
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
        )}
      </ViewportElement>
    </section>
  );
};
