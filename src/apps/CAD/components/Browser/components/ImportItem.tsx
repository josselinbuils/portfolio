import { faEye } from '@fortawesome/free-regular-svg-icons/faEye';
import { faEyeSlash } from '@fortawesome/free-regular-svg-icons/faEyeSlash';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons/faChevronRight';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { toggleVisibility } from '../../../store/actions';
import classes from '../Browser.module.css';
import { BrowserItem, type BrowserItemProps } from './BrowserItem';

export type ImportItemProps = Pick<BrowserItemProps, 'name' | 'onDelete'> & {
  items: BrowserItemProps[];
};

/** Bodies of an imported file, folded to leave the place to the other ones. */
export const ImportItem: FunctionComponent<ImportItemProps> = ({
  items,
  name,
  onDelete,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const isVisible = items.some((item) => item.isVisible);
  const label = isVisible ? 'Hide' : 'Show';

  return (
    <li>
      <div
        className={cn(classes.item, {
          [classes.hidden]: !isVisible,
          [classes.selected]: !isOpen && items.some((item) => item.isSelected),
        })}
      >
        <button
          aria-expanded={isOpen}
          className={classes.name}
          onClick={() => setIsOpen(!isOpen)}
          title={name}
          type="button"
        >
          <FontAwesomeIcon
            className={classes.chevron}
            icon={isOpen ? faChevronDown : faChevronRight}
          />
          <span className={classes.text}>{name}</span>
          <span className={classes.count}>{items.length}</span>
        </button>
        {onDelete && (
          <button
            aria-label={`Delete ${name}`}
            className={cn(classes.action, classes.secondary)}
            onClick={onDelete}
            title="Delete"
            type="button"
          >
            <FontAwesomeIcon icon={faTrashCan} />
          </button>
        )}
        <button
          aria-label={`${label} ${name}`}
          className={classes.action}
          onClick={() => toggleVisibility(items.map(({ id }) => id))}
          title={label}
          type="button"
        >
          <FontAwesomeIcon icon={isVisible ? faEye : faEyeSlash} />
        </button>
      </div>
      {isOpen && (
        <ul className={classes.parts}>
          {items.map((item) => (
            <BrowserItem key={item.id} {...item} />
          ))}
        </ul>
      )}
    </li>
  );
};
