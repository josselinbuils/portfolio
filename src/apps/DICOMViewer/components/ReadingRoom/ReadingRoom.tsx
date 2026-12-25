import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { Suspense } from 'preact/compat';
import { useState } from 'preact/hooks';

import { lazy } from '@/platform/utils/lazy';

import { VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { useViewportUpdates } from '../../hooks/useViewportUpdates';
import { type LayoutProps } from '../../interfaces/LayoutProps';
import { type MouseTool } from '../../interfaces/MouseTool';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { type ViewType } from '../../interfaces/ViewType';
import { Viewport } from '../../models/Viewport';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { switchViewType } from '../../utils/switchViewType';
import { Button } from '../Button';
import { DatasetMenu } from '../DatasetMenu';
import { DepthSlider } from '../DepthSlider';
import { ViewportElement } from '../ViewportElement/ViewportElement';
import { ViewSelector } from '../ViewSelector';
import { Contrast } from './components/Contrast';
import { SliceOverlay } from './components/SliceOverlay';
import { Toolbox } from './components/Toolbox';
import { getDatasetSummary } from './helpers/getDatasetSummary';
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
  const { dataset, viewType } = viewport;
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [stats, setStats] = useState<ViewportStats>();
  const [selection, setSelection] = useState<ToolSelection>({ viewport });
  useViewportUpdates(viewport);

  const isSlice = !viewport.is3D();
  const viewTypes = useAvailableViewTypes(dataset);
  const sliceTypes = viewTypes.filter((type) => !VIEW_TYPES_3D.includes(type));

  if (viewType === 'oblique') {
    sliceTypes.push(viewType);
  }

  // A new viewport gets the default tools
  const currentSelection: ToolSelection =
    selection.viewport === viewport ? selection : { viewport };
  const { left = getDefaultTool(viewport), right = 'zoom' } = currentSelection;

  function resetView(): void {
    onViewportChange(
      Viewport.create(dataset, viewType === 'oblique' ? 'axial' : viewType),
    );
  }

  function selectView(newViewType: ViewType): void {
    onViewportChange(switchViewType(viewport, newViewType));
  }

  return (
    <div className={classes.readingRoom}>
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
            <button
              aria-pressed={!isSlice}
              onClick={() => isSlice && selectView('bones')}
              type="button"
            >
              3D
            </button>
          </ViewSelector>
        )}
        <span className={classes.summary}>{getDatasetSummary(dataset)}</span>
        {!isSlice && (
          <ViewSelector
            className={classes.views3D}
            onSelect={selectView}
            viewType={viewType}
            viewTypes={viewTypes.filter((type) => VIEW_TYPES_3D.includes(type))}
          />
        )}
      </nav>
      <main className={classes.view}>
        <ViewportElement
          onError={onError}
          onStatsUpdate={setStats}
          tools={[left, 'pan', right]}
          viewport={viewport}
        />
        {isSlice && <SliceOverlay viewport={viewport} />}
        {isSlice && (
          <Suspense fallback={null}>
            <ColorPalette
              className={classes.palette}
              open={isPaletteOpen}
              viewport={viewport}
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
        <span className={cn(classes.values, classes.zoom)}>
          Zoom {viewport.getImageZoom().toFixed(2)}
        </span>
      </footer>
    </div>
  );
};
