import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type ViewportStats } from '../../interfaces/ViewportStats';
import { Button } from '../Button';
import { Credit } from '../Credit';
import { DatasetMenu } from '../DatasetMenu';
import { DepthSlider } from '../DepthSlider';
import { Contrast } from './components/Contrast';
import { Figures } from './components/Figures';
import { Palette } from './components/Palette';
import { Panes } from './components/Panes';
import { Toolbox } from './components/Toolbox';
import { ViewButtons } from './components/ViewButtons';
import { getDatasetSummary } from './helpers/getDatasetSummary';
import { useReadingRoom } from './hooks/useReadingRoom';
import { type ReadingRoomProps } from './interfaces/ReadingRoomProps';
import classes from './ReadingRoom.module.css';

export const ReadingRoom: FunctionComponent<ReadingRoomProps> = ({
  active,
  descriptors,
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset } = viewport;
  const {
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
  const [stats, setStats] = useState<ViewportStats>();

  return (
    <div className={cn(classes.readingRoom, { [classes.linked]: isLinked })}>
      <nav aria-label="Views" className={classes.nav}>
        <DatasetMenu
          descriptors={descriptors}
          name={dataset.name}
          onSelect={onDatasetSelect}
        />
        {viewTypes.length > 1 && (
          <div className={classes.views}>
            <ViewButtons
              onSelect={selectView}
              viewType={viewType}
              viewTypes={sliceTypes}
            />
            {viewTypes3D.length > 0 && (
              <button aria-pressed={!isSlice} onClick={select3D} type="button">
                3D
              </button>
            )}
          </div>
        )}
        <span className={classes.summary}>{getDatasetSummary(dataset)}</span>
        {!isSlice && (
          <div className={cn(classes.views, classes.views3D)}>
            <ViewButtons
              onSelect={selectView}
              viewType={viewType}
              viewTypes={viewTypes3D}
            />
          </div>
        )}
      </nav>
      <main
        className={classes.view}
        onPointerDown={({ target }) => {
          if (target instanceof HTMLCanvasElement) {
            dataset.selectMeasure(undefined);
          }
        }}
      >
        <Panes
          active={active}
          onError={onError}
          onStatsUpdate={setStats}
          onViewportChange={onViewportChange}
          panes={panes}
          tools={[left, 'pan', right]}
          viewport={viewport}
        />
        {isSlice && (
          <Palette
            className={classes.palette}
            open={isPaletteOpen}
            viewport={panes[0]}
          />
        )}
      </main>
      <aside className={classes.panel}>
        <section>
          <h2>Mouse</h2>
          <Toolbox
            active={active}
            className={classes.tools}
            left={left}
            onSelect={selectTools}
            right={right}
            viewport={viewport}
          />
        </section>
        {isSlice && (
          <Contrast
            className={classes.contrast}
            onError={onError}
            viewport={viewport}
          />
        )}
        <DepthSlider viewport={viewport} />
        <section className={classes.rendering}>
          <h2>Rendering</h2>
          <Figures>
            <span>{stats?.fps ? `${stats.fps} fps` : '- fps'}</span>
            <span>{stats?.meanRenderDuration?.toFixed(2) ?? '-'} ms</span>
          </Figures>
        </section>
      </aside>
      <footer className={classes.footer}>
        <Button onClick={resetView}>Reset view</Button>
        {isSlice && (
          <Button aria-pressed={isPaletteOpen} onClick={togglePalette}>
            Colours
          </Button>
        )}
        <Credit className={classes.credit} dataset={dataset} />
        <Figures className={classes.zoom}>
          Zoom {viewport.getImageZoom().toFixed(2)}
        </Figures>
      </footer>
    </div>
  );
};
