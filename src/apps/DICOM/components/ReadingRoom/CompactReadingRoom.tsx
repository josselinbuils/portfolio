import { faArrowRotateLeft } from '@fortawesome/free-solid-svg-icons/faArrowRotateLeft';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons/faChevronLeft';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type LayoutProps } from '../../interfaces/LayoutProps';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { Credit } from '../Credit';
import { DatasetMenu } from '../DatasetMenu';
import { DepthSlider } from '../DepthSlider';
import classes from './CompactReadingRoom.module.css';
import { Contrast } from './components/Contrast';
import { MoreMenu } from './components/MoreMenu';
import { Palette } from './components/Palette';
import { Panes } from './components/Panes';
import { Toolbox } from './components/Toolbox';
import { ViewButtons } from './components/ViewButtons';
import { startTap } from './helpers/startTap';
import { useReadingRoom } from './hooks/useReadingRoom';

/** For the small screens: the picture fills them, the controls float over it. */
export const CompactReadingRoom: FunctionComponent<LayoutProps> = ({
  active,
  descriptors,
  layoutChoice,
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset } = viewport;
  const {
    chosenTool,
    isLinked,
    isPaletteOpen,
    isSlice,
    left,
    panes,
    resetView,
    right,
    select3D,
    selectTools,
    selectView,
    sliceTypes,
    togglePalette,
    viewType,
    viewTypes,
    viewTypes3D,
  } = useReadingRoom({ onViewportChange, viewport });
  const [areControlsHidden, setAreControlsHidden] = useState(false);
  // Those of the last movement
  const [stats, updateStats] = useReducer(
    (lastStats: undefined | ViewportStats, newStats: ViewportStats) =>
      newStats.fps > 0 ? newStats : lastStats,
    undefined,
  );
  const lastSliceTypeRef = useRef(sliceTypes[0]);
  const viewsRef = useRef<HTMLElement>(null);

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

  function renderViews() {
    return isSlice ? (
      <>
        <ViewButtons
          onSelect={selectView}
          viewType={viewType}
          viewTypes={sliceTypes}
        />
        {viewTypes3D.length > 0 && (
          <button
            onClick={() => {
              lastSliceTypeRef.current = viewType;
              select3D();
            }}
            type="button"
          >
            3D
          </button>
        )}
      </>
    ) : (
      <>
        <button
          onClick={() => selectView(lastSliceTypeRef.current)}
          type="button"
        >
          <FontAwesomeIcon icon={faChevronLeft} />
          Slices
        </button>
        <ViewButtons
          onSelect={selectView}
          viewType={viewType}
          viewTypes={viewTypes3D}
        />
      </>
    );
  }

  return (
    <div
      className={cn(classes.readingRoom, {
        [classes.bare]: areControlsHidden,
        [classes.linked]: isLinked,
      })}
      onFocusCapture={({ target }) => {
        if ((target as Element).matches(':focus-visible')) {
          setAreControlsHidden(false);
        }
      }}
    >
      <div className={classes.bar}>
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
            onClick={resetView}
            title="Reset view"
            type="button"
          >
            <FontAwesomeIcon icon={faArrowRotateLeft} />
          </button>
          <MoreMenu
            isPaletteOpen={isPaletteOpen}
            layoutChoice={layoutChoice}
            onPaletteToggle={isSlice ? togglePalette : undefined}
            stats={stats}
            viewport={viewport}
          />
        </div>
      </div>
      <main className={classes.view} onPointerDown={handlePointerDown}>
        <Panes
          active={active}
          onError={onError}
          onStatsUpdate={updateStats}
          onViewportChange={onViewportChange}
          panes={panes}
          tools={[left, 'pan', right]}
          viewport={viewport}
        />
      </main>
      <Toolbox
        active={active}
        className={cn(classes.panel, classes.tools)}
        isCompact
        left={left}
        onSelect={selectTools}
        right={right}
        viewport={viewport}
      />
      {/* Once asked, as it may be the default tool */}
      {chosenTool === 'windowing' && (
        <Contrast
          className={cn(classes.panel, classes.contrast)}
          isCompact
          onError={onError}
          viewport={viewport}
        />
      )}
      {isSlice && (
        <Palette
          className={classes.palette}
          open={isPaletteOpen}
          viewport={panes[0]}
        />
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
