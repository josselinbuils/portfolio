import { faEye } from '@fortawesome/free-regular-svg-icons/faEye';
import { faEyeSlash } from '@fortawesome/free-regular-svg-icons/faEyeSlash';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  renameItem,
  togglePainting,
  toggleVisibility,
} from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { ExportButton } from '../../ExportButton/ExportButton';
import classes from '../Browser.module.css';

export type BrowserItemProps = {
  color: string;
  id: string;
  isBody: boolean;
  isSelected: boolean;
  isVisible: boolean;
  name: string;
  onClick: () => void;
  /** Undefined for what cannot be deleted at once. */
  onDelete?: () => void;
  title: string;
};

export const BrowserItem: FunctionComponent<BrowserItemProps> = ({
  color,
  id,
  isBody,
  isSelected,
  isVisible,
  name,
  onClick,
  onDelete,
  title,
}) => {
  const isPickingColor = useCADStore((state) => state.isPickingColor);
  const [isRenaming, setIsRenaming] = useState(false);
  const swatch = (
    <span className={classes.swatch} style={{ background: color }} />
  );

  function rename(input: HTMLInputElement): void {
    const newName = input.value.trim();

    if (newName !== '' && newName !== name) {
      renameItem(id, newName);
    }
    setIsRenaming(false);
  }

  return (
    <li
      className={cn(classes.item, {
        [classes.hidden]: !isVisible,
        [classes.selected]: isSelected,
      })}
    >
      {isRenaming ? (
        <label className={classes.name}>
          {swatch}
          <input
            aria-label={`New name of ${name}`}
            className={classes.input}
            defaultValue={name}
            onBlur={({ currentTarget }) => rename(currentTarget)}
            onKeyDown={(event) => {
              // The keys are not shortcuts here
              event.stopPropagation();

              if (event.key === 'Escape') {
                event.currentTarget.value = name;
              }
              if (['Enter', 'Escape'].includes(event.key)) {
                event.currentTarget.blur();
              }
            }}
            ref={selectText}
          />
        </label>
      ) : (
        <>
          {isBody && (
            <button
              aria-label={`Color and material of ${name}`}
              className={classes.paint}
              onClick={isPickingColor ? onClick : () => togglePainting(id)}
              title={
                isPickingColor
                  ? 'Take its color'
                  : 'Change the color and the material'
              }
              type="button"
            >
              {swatch}
            </button>
          )}
          <button
            className={classes.name}
            onClick={onClick}
            title={title}
            type="button"
          >
            {!isBody && swatch}
            <span className={classes.text}>{name}</span>
          </button>
          <button
            aria-label={`Rename ${name}`}
            className={cn(classes.action, classes.secondary)}
            onClick={() => setIsRenaming(true)}
            title="Rename"
            type="button"
          >
            <FontAwesomeIcon icon={faPen} />
          </button>
          {isBody && (
            <ExportButton
              bodyId={id}
              className={cn(classes.action, classes.secondary)}
              label={`Export ${name}`}
              title="Export"
            >
              <FontAwesomeIcon icon={faDownload} />
            </ExportButton>
          )}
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
            aria-label={`${isVisible ? 'Hide' : 'Show'} ${name}`}
            className={classes.action}
            onClick={() => toggleVisibility([id])}
            title={isVisible ? 'Hide' : 'Show'}
            type="button"
          >
            <FontAwesomeIcon icon={isVisible ? faEye : faEyeSlash} />
          </button>
        </>
      )}
    </li>
  );
};

function selectText(input: HTMLInputElement | null): void {
  input?.select();
}
