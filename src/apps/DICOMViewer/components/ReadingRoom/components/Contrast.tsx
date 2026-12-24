import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { Viewport } from '../../../models/Viewport';
import { ViewportElement } from '../../ViewportElement/ViewportElement';
import classes from '../ReadingRoom.module.css';

const CT_PRESETS = [
  { name: 'Soft', windowCenter: 40, windowWidth: 350 },
  { name: 'Lung', windowCenter: -600, windowWidth: 1500 },
  { name: 'Bone', windowCenter: 400, windowWidth: 1800 },
];

export type ContrastProps = {
  onError: (message: string) => void;
  viewport: Viewport;
};

export const Contrast: FunctionComponent<ContrastProps> = ({
  onError,
  viewport,
}) => {
  // The clones share the camera of the viewport, hence show the same slice
  const presets = useMemo(() => {
    const { dataset, rendererType } = viewport;
    const { windowCenter, windowWidth } = Viewport.create(
      dataset,
      'native',
      rendererType,
    );

    return (
      dataset.frames[0].dicom.modality === 'CT'
        ? CT_PRESETS
        : [{ name: 'Default', windowCenter, windowWidth }]
    ).map((preset) => ({
      ...preset,
      thumbnail: viewport.clone({
        lutComponents: undefined,
        windowCenter: preset.windowCenter,
        windowWidth: preset.windowWidth,
      }),
    }));
  }, [viewport]);

  return (
    <section>
      <h2>Contrast</h2>
      <div className={classes.presets}>
        {presets.map(({ name, thumbnail, windowCenter, windowWidth }) => (
          <button
            aria-pressed={
              viewport.windowCenter === windowCenter &&
              viewport.windowWidth === windowWidth
            }
            key={name}
            onClick={() => {
              viewport.windowCenter = windowCenter;
              viewport.windowWidth = windowWidth;
            }}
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
      </div>
      <p className={classes.values}>
        <span>Center {Math.round(viewport.windowCenter)}</span>
        <span>Width {Math.round(viewport.windowWidth)}</span>
      </p>
    </section>
  );
};
