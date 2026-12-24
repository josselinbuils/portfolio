import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { Suspense } from 'preact/compat';
import { useId, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { lazy } from '@/platform/utils/lazy';

import { VIEW_TYPE_LABELS, VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { useViewportUpdates } from '../../hooks/useViewportUpdates';
import { type DesignProps } from '../../interfaces/DesignProps';
import { type MouseTool } from '../../interfaces/MouseTool';
import { type ViewportStats } from '../../interfaces/ViewportStats';
import { type ViewType } from '../../interfaces/ViewType';
import { Viewport } from '../../models/Viewport';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { switchViewType } from '../../utils/switchViewType';
import { DatasetList } from '../DatasetList/DatasetList';
import { DepthSlider } from '../DepthSlider';
import { ViewportElement } from '../ViewportElement/ViewportElement';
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

export const ReadingRoom: FunctionComponent<DesignProps> = ({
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
  const datasetListId = useId();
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

  function renderView(type: ViewType) {
    return (
      <button
        aria-pressed={type === viewType}
        disabled={type === 'oblique'}
        key={type}
        onClick={() => onViewportChange(switchViewType(viewport, type))}
        type="button"
      >
        {VIEW_TYPE_LABELS[type]}
      </button>
    );
  }

  return (
    <div className={classes.readingRoom}>
      <nav aria-label="Views" className={classes.nav}>
        <button
          className={classes.button}
          popovertarget={datasetListId}
          type="button"
        >
          <strong>{dataset.name}</strong>
          <FontAwesomeIcon icon={faChevronDown} />
        </button>
        <div className={classes.datasets} id={datasetListId} popover="auto">
          <DatasetList
            className={classes.datasetList}
            descriptors={descriptors}
            onSelect={onDatasetSelect}
          />
        </div>
        {viewTypes.length > 1 && (
          <div className={classes.segments}>
            {sliceTypes.map(renderView)}
            <button
              aria-pressed={!isSlice}
              onClick={() =>
                isSlice && onViewportChange(switchViewType(viewport, 'bones'))
              }
              type="button"
            >
              3D
            </button>
          </div>
        )}
        <span className={classes.summary}>{getDatasetSummary(dataset)}</span>
        {!isSlice && (
          <div className={cn(classes.segments, classes.views3D)}>
            {VIEW_TYPES_3D.filter((type) => viewTypes.includes(type)).map(
              renderView,
            )}
          </div>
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
        <button className={classes.button} onClick={resetView} type="button">
          Reset view
        </button>
        {isSlice && (
          <button
            aria-pressed={isPaletteOpen}
            className={classes.button}
            onClick={() => setIsPaletteOpen(!isPaletteOpen)}
            type="button"
          >
            Colours
          </button>
        )}
        <span className={cn(classes.values, classes.zoom)}>
          Zoom {viewport.getImageZoom().toFixed(2)}
        </span>
      </footer>
    </div>
  );
};
