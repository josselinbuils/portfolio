import { faArrowRotateLeft } from '@fortawesome/free-solid-svg-icons/faArrowRotateLeft';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons/faChevronLeft';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { createPortal, Suspense } from 'preact/compat';
import { useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { lazy } from '@/platform/utils/lazy';

import { VIEW_TYPE_LABELS, VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { type LayoutProps } from '../../interfaces/LayoutProps';
import { type MouseTool } from '../../interfaces/MouseTool';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { type ViewType } from '../../interfaces/ViewType';
import { Viewport } from '../../models/Viewport';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { switchViewType } from '../../utils/switchViewType';
import { Credit } from '../Credit';
import { DatasetMenu } from '../DatasetMenu';
import { DepthSlider } from '../DepthSlider';
import { Contrast } from './components/Contrast';
import { MoreMenu } from './components/MoreMenu';
import { Pane } from './components/Pane';
import { Toolbox } from './components/Toolbox';
import { getCrossing } from './helpers/planes';
import { startTap } from './helpers/startTap';
import { usePanes } from './hooks/usePanes';
import classes from './ReadingRoom.module.css';

const ColorPalette = lazy(
  async () => (await import('../ColorPalette/ColorPalette')).ColorPalette,
);

type ToolSelection = {
  left?: MouseTool;
  right?: MouseTool;
  viewport: Viewport;
};

/** The picture fills the window, the controls float over it. */
export const ReadingRoom: FunctionComponent<LayoutProps> = ({
  active,
  descriptors,
  isCompact,
  layoutChoice,
  onDatasetSelect,
  onError,
  onViewportChange,
  titleBar,
  viewport,
}) => {
  const { dataset } = viewport;
  const panes = usePanes(viewport);
  const [firstPane] = panes;
  const isLinked = panes.length > 1;
  // The planes linked to an oblique slice belong to its view
  const { viewType } = firstPane;
  const [areControlsHidden, setAreControlsHidden] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  // Those of the last movement
  const [stats, updateStats] = useReducer(
    (lastStats: undefined | ViewportStats, newStats: ViewportStats) =>
      newStats.fps > 0 ? newStats : lastStats,
    undefined,
  );
  const [selection, setSelection] = useState<ToolSelection>({
    viewport: firstPane,
  });
  const viewsRef = useRef<HTMLElement>(null);

  const isSlice = !viewport.is3D();
  const viewTypes = useAvailableViewTypes(dataset);
  const sliceTypes = viewTypes.filter((type) => !VIEW_TYPES_3D.includes(type));
  const viewTypes3D = viewTypes.filter((type) => VIEW_TYPES_3D.includes(type));
  const lastSliceTypeRef = useRef(sliceTypes[0]);

  // A new view gets the default tools
  const currentSelection: ToolSelection =
    selection.viewport === firstPane ? selection : { viewport: firstPane };
  const { left = getDefaultTool(viewport), right = 'zoom' } = currentSelection;

  useLayoutEffect(() => {
    viewsRef.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [viewType]);

  function handlePointerDown(event: PointerEvent): void {
    // Neither a measure nor a handle
    if (!(event.target instanceof HTMLCanvasElement)) {
      return;
    }
    if (dataset.selectedMeasure) {
      dataset.selectMeasure(undefined);
      return;
    }
    // Otherwise the tap closes the menu
    if (!document.querySelector(':popover-open')) {
      startTap(event, () => setAreControlsHidden((areHidden) => !areHidden));
    }
  }

  function selectView(newViewType: ViewType): void {
    if (isSlice) {
      lastSliceTypeRef.current = viewType;
    }
    onViewportChange(
      isLinked && newViewType === viewType
        ? firstPane
        : switchViewType(
            firstPane,
            newViewType,
            isLinked ? getCrossing(panes.slice(1)) : undefined,
          ),
    );
  }

  function renderViewButtons(types: ViewType[]) {
    return types.map((type) => (
      <button
        aria-pressed={type === viewType}
        key={type}
        onClick={() => selectView(type)}
        type="button"
      >
        {VIEW_TYPE_LABELS[type]}
      </button>
    ));
  }

  function renderViews() {
    return isCompact && !isSlice ? (
      <>
        <button
          onClick={() => selectView(lastSliceTypeRef.current)}
          type="button"
        >
          <FontAwesomeIcon icon={faChevronLeft} />
          Slices
        </button>
        {renderViewButtons(viewTypes3D)}
      </>
    ) : (
      <>
        {renderViewButtons(sliceTypes)}
        {viewTypes3D.length > 0 && (
          <button
            aria-pressed={!isSlice}
            onClick={() =>
              isSlice &&
              selectView(dataset.last3DViewport?.viewType ?? viewTypes3D[0])
            }
            type="button"
          >
            3D
          </button>
        )}
      </>
    );
  }

  const bar = (
    <div className={isCompact ? classes.overlay : classes.bar}>
      <div className={cn(classes.panel, classes.dataset)}>
        <DatasetMenu
          descriptors={descriptors}
          name={dataset.name}
          onSelect={onDatasetSelect}
        />
      </div>
      {viewTypes.length > 1 && (
        <nav
          aria-label="Views"
          className={cn(classes.panel, classes.views)}
          ref={viewsRef}
        >
          {renderViews()}
        </nav>
      )}
      <div className={cn(classes.panel, classes.actions)}>
        <button
          aria-label="Reset view"
          onClick={() => onViewportChange(Viewport.create(dataset, viewType))}
          title="Reset view"
          type="button"
        >
          <FontAwesomeIcon icon={faArrowRotateLeft} />
        </button>
        <MoreMenu
          isPaletteOpen={isPaletteOpen}
          layoutChoice={layoutChoice}
          onPaletteToggle={
            isSlice ? () => setIsPaletteOpen(!isPaletteOpen) : undefined
          }
          stats={stats}
          viewport={viewport}
        >
          {isCompact && <Credit className={classes.credit} dataset={dataset} />}
        </MoreMenu>
      </div>
    </div>
  );

  return (
    <div
      className={cn(classes.readingRoom, {
        [classes.bare]: areControlsHidden,
        [classes.compact]: isCompact,
        [classes.linked]: isLinked,
      })}
      onFocusCapture={({ target }) => {
        if ((target as Element).matches(':focus-visible')) {
          setAreControlsHidden(false);
        }
      }}
    >
      {isCompact ? bar : titleBar && createPortal(bar, titleBar)}
      <main className={classes.view} onPointerDown={handlePointerDown}>
        {panes.map((pane) => (
          <Pane
            active={active}
            key={pane === firstPane ? 'first' : pane.viewType}
            onEnlarge={
              pane === viewport ? undefined : () => onViewportChange(pane)
            }
            onError={onError}
            onStatsUpdate={pane === firstPane ? updateStats : undefined}
            panes={panes}
            tools={[left, 'pan', right]}
            viewport={pane}
          />
        ))}
      </main>
      {!isCompact && !isSlice && (
        <div
          aria-label="3D views"
          className={cn(classes.panel, classes.looks)}
          role="group"
        >
          {renderViewButtons(viewTypes3D)}
        </div>
      )}
      <Toolbox
        active={active}
        left={left}
        onSelect={(tools) => setSelection({ ...currentSelection, ...tools })}
        right={right}
        viewport={viewport}
      />
      {/* Once asked, as it may be the default tool */}
      {currentSelection.left === 'windowing' && (
        <Contrast onError={onError} viewport={viewport} />
      )}
      {isSlice && (
        <Suspense fallback={null}>
          <ColorPalette
            className={classes.palette}
            open={isPaletteOpen}
            viewport={firstPane}
          />
        </Suspense>
      )}
      <div className={classes.bottom}>
        <div className={cn(classes.panel, classes.depth)}>
          <DepthSlider viewport={viewport} />
        </div>
        <Credit className={classes.credit} dataset={dataset} />
      </div>
    </div>
  );
};
