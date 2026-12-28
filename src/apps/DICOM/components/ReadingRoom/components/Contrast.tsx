import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { Viewport } from '../../../models/Viewport';
import { hasDensities } from '../../../utils/hasDensities';
import { ViewportElement } from '../../ViewportElement/ViewportElement';
import classes from './Contrast.module.css';
import { Figures } from './Figures';

const CT_PRESETS = [
  { name: 'Soft', windowCenter: 40, windowWidth: 350 },
  { name: 'Lung', windowCenter: -600, windowWidth: 1500 },
  { name: 'Bone', windowCenter: 400, windowWidth: 1800 },
];

export type ContrastProps = {
  className: string;
  isCompact?: boolean;
  onError: (message: string) => void;
  viewport: Viewport;
};

export const Contrast: FunctionComponent<ContrastProps> = ({
  className,
  isCompact,
  onError,
  viewport,
}) => {
  // The clones share the camera of the viewport, hence show the same slice
  const presets = useMemo(() => {
    const { dataset } = viewport;
    const { windowCenter, windowWidth } = Viewport.create(dataset, 'native');

    return [
      { name: 'Default', windowCenter, windowWidth },
      ...(hasDensities(dataset) ? CT_PRESETS : []),
    ].map((preset) => ({
      ...preset,
      thumbnail: viewport.clone({
        lutComponents: undefined,
        windowCenter: preset.windowCenter,
        windowWidth: preset.windowWidth,
      }),
    }));
  }, [viewport]);

  return (
    <section aria-label="Contrast" className={className}>
      {!isCompact && <h2>Contrast</h2>}
      <div className={cn(classes.presets, { [classes.compact]: isCompact })}>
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
      <Figures>
        <span>Center {Math.round(viewport.windowCenter)}</span>
        <span>Width {Math.round(viewport.windowWidth)}</span>
      </Figures>
    </section>
  );
};
