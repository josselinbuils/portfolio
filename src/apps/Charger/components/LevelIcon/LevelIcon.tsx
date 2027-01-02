import { faExclamation } from '@fortawesome/free-solid-svg-icons/faExclamation';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type Level } from '../../interfaces';
import classes from './LevelIcon.module.css';

const LABELS = { critical: 'Fault', warning: 'Warning' };

export const LevelIcon: FunctionComponent<{ level: Level }> = ({ level }) =>
  level === 'info' ? null : (
    <span
      aria-label={LABELS[level]}
      className={cn(classes.icon, classes[level])}
      role="img"
      title={LABELS[level]}
    >
      <FontAwesomeIcon icon={level === 'critical' ? faXmark : faExclamation} />
    </span>
  );
