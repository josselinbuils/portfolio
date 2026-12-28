import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faEllipsis } from '@fortawesome/free-solid-svg-icons/faEllipsis';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type ViewportStats } from '../../../interfaces/ViewportStats';
import { type Viewport } from '../../../models/Viewport';
import { Credit } from '../../Credit';
import { PopoverButton } from '../../PopoverButton';
import classes from '../CompactReadingRoom.module.css';
import { getDatasetSummary } from '../helpers/getDatasetSummary';
import { Figures } from './Figures';

export type MoreMenuProps = {
  isPaletteOpen: boolean;
  /** Missing for the views without colours to choose. */
  onPaletteToggle: (() => void) | undefined;
  stats: ViewportStats | undefined;
  viewport: Viewport;
};

export const MoreMenu: FunctionComponent<MoreMenuProps> = ({
  isPaletteOpen,
  onPaletteToggle,
  stats,
  viewport,
}) => (
  <PopoverButton
    button={<FontAwesomeIcon icon={faEllipsis} />}
    className={classes.more}
    label="More"
  >
    {onPaletteToggle && (
      <>
        <button
          aria-pressed={isPaletteOpen}
          onClick={({ currentTarget }) => {
            currentTarget.closest<HTMLElement>('[popover]')!.hidePopover();
            onPaletteToggle();
          }}
          type="button"
        >
          Colours
          {isPaletteOpen && <FontAwesomeIcon icon={faCheck} />}
        </button>
        <hr />
      </>
    )}
    {[
      ['Scan', getDatasetSummary(viewport.dataset)],
      ['Zoom', viewport.getImageZoom().toFixed(2)],
      [
        'Rendering',
        stats
          ? `${stats.fps} fps, ${stats.meanRenderDuration?.toFixed(2)} ms`
          : '-',
      ],
    ].map(([name, value]) => (
      <Figures className={classes.figures} key={name}>
        <span>{name}</span>
        <span>{value}</span>
      </Figures>
    ))}
    <Credit className={classes.credit} dataset={viewport.dataset} />
  </PopoverButton>
);
