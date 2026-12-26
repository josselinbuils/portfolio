import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { VIEW_TYPE_LABELS, VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { useViewportUpdates } from '../../hooks/useViewportUpdates';
import { type LayoutProps } from '../../interfaces/LayoutProps';
import { type ViewType } from '../../interfaces/ViewType';
import { getDefaultTool } from '../../utils/getDefaultTool';
import { getSlices, moveToSlice } from '../../utils/slices';
import { switchViewType } from '../../utils/switchViewType';
import { Button } from '../Button';
import { Credit } from '../Credit';
import { DatasetMenu } from '../DatasetMenu';
import { DepthSlider } from '../DepthSlider';
import { Slider } from '../Slider';
import { ViewportElement } from '../ViewportElement/ViewportElement';
import { createThumbnail } from './helpers/createThumbnail';
import classes from './Specimen.module.css';

const LOOKS: ViewType[] = [...VIEW_TYPES_3D, 'axial', 'coronal', 'sagittal'];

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
  cut: {
    text: 'The body is cut flat, and the cut shows the scan. Move the slider to go down.',
    title: 'Cut in two',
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

export const Specimen: FunctionComponent<LayoutProps> = ({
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
        ? LOOKS.map((lookType) => ({
            lookType,
            thumbnail: createThumbnail(dataset, lookType),
          }))
        : [],
    [dataset],
  );
  const looks = allLooks.filter(({ lookType }) => viewTypes.includes(lookType));
  const { text, title } = TEXTS[viewType];

  function renderSliceSlider() {
    const { count, index } = getSlices(viewport);

    return count > 1 ? (
      <Slider
        // As wide for each slice, so that the slider does not move
        end={`${String(index + 1).padStart(String(count).length, '\u2007')} of ${count}`}
        label="Slice"
        max={count - 1}
        onChange={(value) => moveToSlice(viewport, value)}
        start="Slice"
        value={index}
      />
    ) : null;
  }

  function selectNextDataset(): void {
    const index = descriptors.findIndex(({ name }) => name === dataset.name);
    onDatasetSelect(descriptors[(index + 1) % descriptors.length]);
  }

  return (
    <>
      <div className={classes.specimen}>
        <ViewportElement
          className={classes.view}
          onError={onError}
          tools={[getDefaultTool(viewport), 'pan', 'zoom']}
          viewport={viewport}
        />
        <section className={classes.text}>
          <h1>{title}</h1>
          <p>{text}</p>
          <DepthSlider viewport={viewport} />
          {!viewport.is3D() && renderSliceSlider()}
        </section>
        {looks.length > 0 && (
          <nav aria-label="Looks" className={classes.looks}>
            {looks.map(({ lookType, thumbnail }) => (
              <button
                aria-pressed={lookType === viewType}
                key={lookType}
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
                {VIEW_TYPE_LABELS[lookType]}
              </button>
            ))}
          </nav>
        )}
        <div className={classes.datasets}>
          <DatasetMenu
            descriptors={descriptors}
            name={dataset.name}
            onSelect={onDatasetSelect}
          />
          <Button onClick={selectNextDataset}>Next dataset</Button>
        </div>
      </div>
      <Credit className={classes.credit} dataset={dataset} />
    </>
  );
};
