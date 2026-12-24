import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { DEPTHS, VIEW_TYPE_LABELS, VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { useViewportUpdates } from '../../hooks/useViewportUpdates';
import { type DesignProps } from '../../interfaces/DesignProps';
import { type ViewType } from '../../interfaces/ViewType';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { getSlices, moveToSlice } from '../../utils/slices';
import { switchViewType } from '../../utils/switchViewType';
import { ViewportElement } from '../ViewportElement/ViewportElement';
import { Slider } from './components/Slider';
import { createThumbnail } from './helpers/createThumbnail';
import classes from './Specimen.module.css';

const LOOKS: { name: string; viewType: ViewType }[] = [
  ...VIEW_TYPES_3D.map((viewType) => ({
    name: VIEW_TYPE_LABELS[viewType],
    viewType,
  })),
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
  cinematic: {
    text: 'Light bounces in the scan as in a photo studio. Let it rest a few seconds.',
    title: 'The portrait',
  },
  coronal: {
    text: 'The scan facing you, cut from left to right. Scroll to go deeper.',
    title: 'A front slice',
  },
  cut: {
    text: 'The body is cut flat, and the cut shows the scan. Move the slider to go down.',
    title: 'Cut in two',
  },
  engraving: {
    text: 'Lines follow the bones, closer in the shadows, like in an old atlas.',
    title: 'An old plate',
  },
  hologram: {
    text: 'Only the borders between the tissues glow, the rest lets light through.',
    title: 'A hologram',
  },
  layers: {
    text: 'Skin, then muscles, then bones from top to bottom, lit as in a photo studio.',
    title: 'Layer by layer',
  },
  native: {
    text: 'What the scanner recorded, before any computation.',
    title: 'As recorded',
  },
  oblique: {
    text: 'The scan cut at an angle. Scroll to go through the slices.',
    title: 'A tilted slice',
  },
  peel: {
    text: 'Move the slider to go through the skin, the muscles and the organs.',
    title: 'Peel it',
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
    text: 'Each tissue lets some light through, by density. Drag to turn it.',
    title: 'Under the skin',
  },
  vessels: {
    text: 'A contrast product brightens the blood: vessels and organs stand out.',
    title: 'The blood',
  },
  xray: {
    text: 'Every ray adds up all that it goes through, like on a film.',
    title: 'An X-ray',
  },
};

export const Specimen: FunctionComponent<DesignProps> = ({
  descriptors,
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset, viewType } = viewport;
  useViewportUpdates(viewport);

  const viewTypes = useAvailableViewTypes(dataset);
  const allLooks = useMemo(
    () =>
      dataset.is3D
        ? LOOKS.map((look) => ({
            ...look,
            thumbnail: createThumbnail(dataset, look.viewType),
          }))
        : [],
    [dataset],
  );
  const looks = allLooks.filter((look) => viewTypes.includes(look.viewType));
  const { text, title } = TEXTS[viewType];

  function renderSlider() {
    const depth = DEPTHS[viewType];

    if (depth !== undefined) {
      return (
        <Slider
          className={classes.depth}
          end={depth.end}
          label={depth.label}
          max={100}
          onChange={(value) => {
            viewport.depth = value / 100;
          }}
          start={depth.start}
          value={Math.round(viewport.depth * 100)}
        />
      );
    }
    if (viewport.is3D()) {
      return null;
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

  function selectNextDataset(): void {
    const index = descriptors.findIndex(({ name }) => name === dataset.name);
    onDatasetSelect(descriptors[(index + 1) % descriptors.length]);
  }

  return (
    <div className={classes.specimen}>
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
              aria-pressed={lookType === viewType}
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
