import { faFile } from '@fortawesome/free-regular-svg-icons/faFile';
import { faFloppyDisk } from '@fortawesome/free-regular-svg-icons/faFloppyDisk';
import { faFolderOpen } from '@fortawesome/free-regular-svg-icons/faFolderOpen';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { type FunctionComponent } from 'preact';

import classes from '../Toolbar.module.css';

export type FileButtonsProps = {
  /** In a menu, with their names. */
  isMenu?: boolean;
  onClear: () => void;
  onEnlarge: () => void;
  onOpenImage: () => void;
  onSaveImage: () => void;
};

export const FileButtons: FunctionComponent<FileButtonsProps> = ({
  isMenu = false,
  onClear,
  onEnlarge,
  onOpenImage,
  onSaveImage,
}) => (
  <>
    {[
      {
        icon: <FontAwesomeIcon icon={faFile} />,
        label: 'New image',
        name: 'New',
        onClick: onClear,
        title: 'New',
      },
      {
        icon: <FontAwesomeIcon icon={faFolderOpen} />,
        label: 'Open image',
        name: 'Open',
        onClick: onOpenImage,
        title: 'Open',
      },
      {
        icon: <FontAwesomeIcon icon={faFloppyDisk} />,
        label: 'Save image',
        name: 'Save',
        onClick: onSaveImage,
        title: 'Save (⌘S)',
      },
      {
        icon: (
          <span aria-hidden="true" className={classes.enlargeIcon}>
            ×2
          </span>
        ),
        label: 'Enlarge the image',
        name: 'Enlarge with AI',
        onClick: onEnlarge,
        title: 'Enlarge the image twice, with AI',
      },
    ].map(({ icon, label, name, onClick, title }) => (
      <button
        aria-label={isMenu ? undefined : label}
        className={isMenu ? classes.menuItem : classes.actionBtn}
        key={name}
        onClick={({ currentTarget }) => {
          currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
          onClick();
        }}
        title={title}
        type="button"
      >
        {icon}
        {isMenu && name}
      </button>
    ))}
  </>
);
