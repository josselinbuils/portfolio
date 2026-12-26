import { faEye } from '@fortawesome/free-regular-svg-icons/faEye';
import { faEyeSlash } from '@fortawesome/free-regular-svg-icons/faEyeSlash';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { renameItem, toggleVisibility } from '../../../store/actions';
import { type FileFormat } from '../../../types/Feature';
import classes from '../Browser.module.css';

export type BrowserItemProps = {
  color: string;
  id: string;
  isSelected: boolean;
  isVisible: boolean;
  name: string;
  onClick: () => void;
  onExport?: (format: FileFormat) => void;
  title: string;
};

export const BrowserItem: FunctionComponent<BrowserItemProps> = ({
  color,
  id,
  isSelected,
  isVisible,
  name,
  onClick,
  onExport,
  title,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const { menuElement, showMenu } = useMenu();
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
          <button
            className={classes.name}
            onClick={onClick}
            title={title}
            type="button"
          >
            {swatch}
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
          {onExport && (
            <button
              aria-label={`Export ${name}`}
              className={cn(classes.action, classes.secondary)}
              onClick={({ currentTarget }) => {
                const { bottom, left } = currentTarget.getBoundingClientRect();

                showMenu({
                  className: classes.menu,
                  items: (['step', 'stl'] as const).map((format) => ({
                    onClick: () => onExport(format),
                    title: `Export as ${format.toUpperCase()}`,
                  })),
                  position: { x: left, y: bottom },
                });
              }}
              title="Export"
              type="button"
            >
              <FontAwesomeIcon icon={faDownload} />
            </button>
          )}
          <button
            aria-label={`${isVisible ? 'Hide' : 'Show'} ${name}`}
            className={classes.action}
            onClick={() => toggleVisibility(id)}
            title={isVisible ? 'Hide' : 'Show'}
            type="button"
          >
            <FontAwesomeIcon icon={isVisible ? faEye : faEyeSlash} />
          </button>
          {menuElement}
        </>
      )}
    </li>
  );
};

function selectText(input: HTMLInputElement | null): void {
  input?.select();
}
