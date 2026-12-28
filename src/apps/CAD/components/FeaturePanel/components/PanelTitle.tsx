import { faChevronRight } from '@fortawesome/free-solid-svg-icons/faChevronRight';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { Icon, type IconName } from '../../Icon';
import classes from '../FeaturePanel.module.css';

export type PanelTitleProps = { icon: IconName };

/** Folds its panel to a row on a small screen, which leaves the view free. */
export const PanelTitle: FunctionComponent<PanelTitleProps> = ({
  children,
  icon,
}) => {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <h2 className={classes.title}>
      <button
        aria-expanded={isOpen}
        aria-label="Settings"
        className={classes.fold}
        onClick={() => setIsOpen(!isOpen)}
        type="button"
      >
        <FontAwesomeIcon icon={faChevronRight} />
      </button>
      <Icon name={icon} />
      {children}
    </h2>
  );
};
