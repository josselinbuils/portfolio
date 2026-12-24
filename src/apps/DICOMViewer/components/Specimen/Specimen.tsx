import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { useViewportUpdates } from '../../hooks/useViewportUpdates';
import { type DesignProps } from '../../interfaces/DesignProps';
import { type ViewType } from '../../interfaces/ViewType';
import { getAvailableViewTypes } from '../../utils/getAvailableViewTypes';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { getSlices, moveToSlice } from '../../utils/slices';
import { switchViewType } from '../../utils/switchViewType';
import { ViewportElement } from '../ViewportElement/ViewportElement';
import { Slider } from './components/Slider';
import { createThumbnail } from './helpers/createThumbnail';
import classes from './Specimen.module.css';

const LOOKS: { name: string; viewType: ViewType }[] = [
  { name: 'Tissues', viewType: 'tissues' },
  { name: 'Bones', viewType: 'bones' },
  { name: 'Skin', viewType: 'skin' },
  { name: 'Front', viewType: 'coronal' },
  { name: 'Side', viewType: 'sagittal' },
  { name: 'Across', viewType: 'axial' },
];

const TEXTS: Record<ViewType, { text: string; title: string }> = {
  axial: {
    text: 'The scan cut across, from one end to the other. Scroll to go through the slices.',
    title: 'A cross-section',
  },
  bones: {
    text: 'Every ray stops at the first dense voxel. Drag to turn it.',
    title: 'The skeleton',
  },
  coronal: {
    text: 'The scan facing you, cut from left to right. Scroll to go deeper.',
    title: 'A front slice',
  },
  native: {
    text: 'What the scanner recorded, before any computation.',
    title: 'As recorded',
  },
  oblique: {
    text: 'The scan cut at an angle. Scroll to go through the slices.',
    title: 'A tilted slice',
  },
  sagittal: {
    text: 'The scan seen from the side, cut from front to back. Scroll to go deeper.',
    title: 'A side slice',
  },
  skin: {
    text: 'The rays stop at the surface. Drag to turn it.',
    title: 'The surface',
  },
  tissues: {
    text: 'Each tissue lets some light through, by density. Move the slider to reach the bones.',
    title: 'Under the skin',
  },
};

export const Specimen: FunctionComponent<DesignProps> = ({
  descriptors,
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset, peeling, rendererType, viewType } = viewport;
  useViewportUpdates(viewport);

  const viewTypes = getAvailableViewTypes(dataset, rendererType);
  const looks = useMemo(
    () =>
      LOOKS.filter((look) =>
        getAvailableViewTypes(dataset, rendererType).includes(look.viewType),
      ).map((look) => ({
        ...look,
        thumbnail: createThumbnail(dataset, look.viewType, rendererType),
      })),
    [dataset, rendererType],
  );
  // Peeled tissues show the bones
  const currentLook =
    viewType === 'tissues' && peeling > 0.5 ? 'bones' : viewType;
  const { text, title } = TEXTS[currentLook];

  function renderSlider() {
    if (viewport.is3D()) {
      return viewTypes.includes('tissues') && viewType !== 'skin' ? (
        <Slider
          className={classes.depth}
          end="Bones"
          label="Depth, from tissues to bones"
          max={100}
          onChange={peel}
          start="Tissues"
          value={viewType === 'bones' ? 100 : Math.round(peeling * 100)}
        />
      ) : null;
    }
    const { count, index } = getSlices(viewport);

    return count > 1 ? (
      <Slider
        end={`of ${count}`}
        label="Slice"
        max={count - 1}
        onChange={(value) => moveToSlice(viewport, value)}
        start={`Slice ${index + 1}`}
        value={index}
      />
    ) : null;
  }

  function peel(value: number): void {
    // oxlint-disable-next-line react-hooks/immutability
    viewport.viewType = value === 100 ? 'bones' : 'tissues';
    viewport.peeling = value / 100;
  }

  function selectNextDataset(): void {
    const index = descriptors.findIndex(({ name }) => name === dataset.name);
    onDatasetSelect(descriptors[(index + 1) % descriptors.length]);
  }

  return (
    <div className={cn(classes.specimen, { [classes.flat]: !dataset.is3D })}>
      <ViewportElement
        className={classes.view}
        onError={onError}
        tools={[getDefaultTool(viewport), 'pan', 'zoom']}
        viewport={viewport}
      />
      <div className={classes.text}>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {renderSlider()}
      {looks.length > 0 && (
        <nav aria-label="Looks" className={classes.looks}>
          {looks.map(({ name, thumbnail, viewType: lookType }) => (
            <button
              aria-pressed={lookType === currentLook}
              key={name}
              onClick={() =>
                onViewportChange(switchViewType(viewport, lookType))
              }
              type="button"
            >
              <ViewportElement
                className={classes.thumbnail}
                onError={onError}
                viewport={thumbnail}
              />
              {name}
            </button>
          ))}
        </nav>
      )}
      <div className={classes.scans}>
        <strong>{dataset.name}</strong>
        <button onClick={() => onDatasetSelect(undefined)} type="button">
          All scans
        </button>
        <button
          className={classes.primary}
          onClick={selectNextDataset}
          type="button"
        >
          Next scan
        </button>
      </div>
    </div>
  );
};
