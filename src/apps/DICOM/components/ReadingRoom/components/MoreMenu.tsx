import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faEllipsis } from '@fortawesome/free-solid-svg-icons/faEllipsis';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type LayoutProps } from '../../../interfaces/LayoutProps';
import { type ViewportStats } from '../../../interfaces/ViewportStats';
import { Credit } from '../../Credit';
import { PopoverButton } from '../../PopoverButton';
import classes from '../CompactReadingRoom.module.css';
import { getDatasetSummary } from '../helpers/getDatasetSummary';
import { Figures } from './Figures';

export type MoreMenuProps = Pick<LayoutProps, 'layoutChoice' | 'viewport'> & {
  isPaletteOpen: boolean;
  /** Missing for the views without colours to choose. */
  onPaletteToggle: (() => void) | undefined;
  stats: ViewportStats | undefined;
};

export const MoreMenu: FunctionComponent<MoreMenuProps> = ({
  isPaletteOpen,
  layoutChoice,
  onPaletteToggle,
  stats,
  viewport,
}) => {
  function renderChoice(label: string, isChosen: boolean, onClick: () => void) {
    return (
      <button
        aria-pressed={isChosen}
        key={label}
        onClick={({ currentTarget }) => {
          currentTarget.closest<HTMLElement>('[popover]')!.hidePopover();
          onClick();
        }}
        type="button"
      >
        {label}
        {isChosen && <FontAwesomeIcon icon={faCheck} />}
      </button>
    );
  }

  return (
    <PopoverButton
      button={<FontAwesomeIcon icon={faEllipsis} />}
      className={classes.more}
      label="More"
    >
      {layoutChoice.options.map(({ label, value }) =>
        renderChoice(label, value === layoutChoice.value, () =>
          layoutChoice.onChange(value),
        ),
      )}
      {onPaletteToggle && (
        <>
          <hr />
          {renderChoice('Colours', isPaletteOpen, onPaletteToggle)}
        </>
      )}
      <hr />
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
};
