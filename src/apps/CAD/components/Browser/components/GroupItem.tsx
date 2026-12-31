import { faEye } from '@fortawesome/free-regular-svg-icons/faEye';
import { faEyeSlash } from '@fortawesome/free-regular-svg-icons/faEyeSlash';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons/faChevronRight';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faObjectUngroup } from '@fortawesome/free-solid-svg-icons/faObjectUngroup';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  deleteBodies,
  renameGroup,
  selectBodies,
  toggleVisibility,
  ungroup,
} from '../../../store/actions';
import { isAdding } from '../../../utils/isAdding';
import { ExportButton } from '../../ExportButton/ExportButton';
import classes from '../Browser.module.css';
import { type BrowserItemProps } from './BrowserItem';
import { NameInput } from './NameInput';

export type GroupItemProps = {
  /** Whether a group that was just made is inside of it. */
  hasNewGroup: boolean;
  id: string;
  isEditing: boolean;
  /** Its name is typed at once. */
  isNew: boolean;
  items: BrowserItemProps[];
  name: string;
};

/** Bodies that are folded to leave the place to the other ones. */
export const GroupItem: FunctionComponent<GroupItemProps> = ({
  children,
  hasNewGroup,
  id,
  isEditing,
  isNew,
  items,
  name,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(isNew);
  const bodyIds = items.map((item) => item.id);
  const visibleItems = items.filter((item) => item.isVisible);
  const isVisible = visibleItems.length > 0;
  const label = isVisible ? 'Hide' : 'Show';
  const chevron = (
    <FontAwesomeIcon
      className={classes.chevron}
      icon={isOpen ? faChevronDown : faChevronRight}
    />
  );

  useEffect(() => {
    if (hasNewGroup) {
      setIsOpen(true);
    }
  }, [hasNewGroup]);

  return (
    <li>
      <div
        className={cn(classes.item, {
          [classes.hidden]: !isVisible,
          [classes.selected]: !isOpen && items.some((item) => item.isSelected),
        })}
      >
        {isRenaming ? (
          <label className={classes.name}>
            {chevron}
            <NameInput
              name={name}
              onClose={(newName) => {
                renameGroup(id, newName);
                setIsRenaming(false);
              }}
            />
          </label>
        ) : (
          <>
            <button
              aria-expanded={isOpen}
              className={classes.name}
              onClick={(event) => {
                if (isAdding(event) && !isEditing) {
                  selectBodies(bodyIds);
                } else {
                  setIsOpen(!isOpen);
                }
              }}
              title={name}
              type="button"
            >
              {chevron}
              <span className={classes.text}>{name}</span>
              <span className={classes.count}>{items.length}</span>
            </button>
            {!isEditing && (
              <button
                aria-label={`Ungroup ${name}`}
                className={cn(classes.action, classes.secondary)}
                onClick={() => ungroup(id)}
                title="Ungroup"
                type="button"
              >
                <FontAwesomeIcon icon={faObjectUngroup} />
              </button>
            )}
            <button
              aria-label={`Rename ${name}`}
              className={cn(classes.action, classes.secondary)}
              onClick={() => setIsRenaming(true)}
              title="Rename"
              type="button"
            >
              <FontAwesomeIcon icon={faPen} />
            </button>
            <ExportButton
              bodyIds={
                isVisible ? visibleItems.map((item) => item.id) : bodyIds
              }
              className={cn(classes.action, classes.secondary)}
              fileName={name}
              label={`Export ${name}`}
              title="Export"
            >
              <FontAwesomeIcon icon={faDownload} />
            </ExportButton>
            {!isEditing && (
              <button
                aria-label={`Delete ${name}`}
                className={cn(classes.action, classes.secondary)}
                onClick={() => deleteBodies(bodyIds)}
                title="Delete"
                type="button"
              >
                <FontAwesomeIcon icon={faTrashCan} />
              </button>
            )}
            <button
              aria-label={`${label} ${name}`}
              className={classes.action}
              onClick={() => toggleVisibility(bodyIds)}
              title={label}
              type="button"
            >
              <FontAwesomeIcon icon={isVisible ? faEye : faEyeSlash} />
            </button>
          </>
        )}
      </div>
      {isOpen && <ul className={classes.parts}>{children}</ul>}
    </li>
  );
};
