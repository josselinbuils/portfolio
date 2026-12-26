import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { Suspense } from 'preact/compat';
import { useState } from 'preact/hooks';

import { lazy } from '@/platform/utils/lazy';

import { VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { type LayoutProps } from '../../interfaces/LayoutProps';
import { type MouseTool } from '../../interfaces/MouseTool';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { type ViewType } from '../../interfaces/ViewType';
import { Viewport } from '../../models/Viewport';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { switchViewType } from '../../utils/switchViewType';
import { Button } from '../Button';
import { Credit } from '../Credit';
import { DatasetMenu } from '../DatasetMenu';
import { DepthSlider } from '../DepthSlider';
import { ViewSelector } from '../ViewSelector';
import { Contrast } from './components/Contrast';
import { Pane } from './components/Pane';
import { Toolbox } from './components/Toolbox';
import { getDatasetSummary } from './helpers/getDatasetSummary';
import { getCrossing } from './helpers/planes';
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

export const ReadingRoom: FunctionComponent<LayoutProps> = ({
  active,
  descriptors,
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset } = viewport;
  const panes = usePanes(viewport);
  const [firstPane] = panes;
  const isLinked = panes.length > 1;
  // The planes linked to an oblique slice belong to its view
  const { viewType } = firstPane;
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [stats, setStats] = useState<ViewportStats>();
  const [selection, setSelection] = useState<ToolSelection>({
    viewport: firstPane,
  });

  const isSlice = !viewport.is3D();
  const viewTypes = useAvailableViewTypes(dataset);
  const sliceTypes = viewTypes.filter((type) => !VIEW_TYPES_3D.includes(type));
  const viewTypes3D = viewTypes.filter((type) => VIEW_TYPES_3D.includes(type));

  // A new view gets the default tools
  const currentSelection: ToolSelection =
    selection.viewport === firstPane ? selection : { viewport: firstPane };
  const { left = getDefaultTool(viewport), right = 'zoom' } = currentSelection;

  function resetView(): void {
    onViewportChange(Viewport.create(dataset, viewType));
  }

  function selectView(newViewType: ViewType): void {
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

  return (
    <div className={cn(classes.readingRoom, { [classes.linked]: isLinked })}>
      <nav aria-label="Views" className={classes.nav}>
        <DatasetMenu
          descriptors={descriptors}
          name={dataset.name}
          onSelect={onDatasetSelect}
        />
        {viewTypes.length > 1 && (
          <ViewSelector
            onSelect={selectView}
            viewType={viewType}
            viewTypes={sliceTypes}
          >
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
          </ViewSelector>
        )}
        <span className={classes.summary}>{getDatasetSummary(dataset)}</span>
        {!isSlice && (
          <ViewSelector
            className={classes.views3D}
            onSelect={selectView}
            viewType={viewType}
            viewTypes={viewTypes3D}
          />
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
        {panes.map((pane) => (
          <Pane
            active={active}
            key={pane === firstPane ? 'first' : pane.viewType}
            onEnlarge={
              pane === viewport ? undefined : () => onViewportChange(pane)
            }
            onError={onError}
            onStatsUpdate={pane === firstPane ? setStats : undefined}
            panes={panes}
            tools={[left, 'pan', right]}
            viewport={pane}
          />
        ))}
        {isSlice && (
          <Suspense fallback={null}>
            <ColorPalette
              className={classes.palette}
              open={isPaletteOpen}
              viewport={firstPane}
            />
          </Suspense>
        )}
      </main>
      <aside className={classes.panel}>
        <Toolbox
          active={active}
          left={left}
          onSelect={(tools) => setSelection({ ...currentSelection, ...tools })}
          right={right}
          viewport={viewport}
        />
        {isSlice && <Contrast onError={onError} viewport={viewport} />}
        <DepthSlider viewport={viewport} />
        <section className={classes.rendering}>
          <h2>Rendering</h2>
          <p className={classes.values}>
            <span>{stats?.fps ? `${stats.fps} fps` : '- fps'}</span>
            <span>{stats?.meanRenderDuration?.toFixed(2) ?? '-'} ms</span>
          </p>
        </section>
      </aside>
      <footer className={classes.footer}>
        <Button onClick={resetView}>Reset view</Button>
        {isSlice && (
          <Button
            aria-pressed={isPaletteOpen}
            onClick={() => setIsPaletteOpen(!isPaletteOpen)}
          >
            Colours
          </Button>
        )}
        <Credit className={classes.credit} dataset={dataset} />
        <span className={cn(classes.values, classes.zoom)}>
          Zoom {viewport.getImageZoom().toFixed(2)}
        </span>
      </footer>
    </div>
  );
};
