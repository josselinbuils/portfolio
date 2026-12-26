import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from '../SheetTabs.module.css';

export type SheetTabProps = {
  isActive: boolean;
  isRenaming: boolean;
  name: string;
  onOpenMenu: (position: { x: number; y: number }) => void;
  /** Without name if it was cancelled. */
  onRename: (name?: string) => void;
  onSelect: () => void;
  onStartRenaming: () => void;
};

export const SheetTab: FunctionComponent<SheetTabProps> = ({
  isActive,
  isRenaming,
  name,
  onOpenMenu,
  onRename,
  onSelect,
  onStartRenaming,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const tabRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isActive) {
      tabRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [isActive]);

  useLayoutEffect(() => {
    if (isRenaming) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isRenaming]);

  return (
    <div
      className={cn(classes.tab, { [classes.active]: isActive })}
      onContextMenu={(event) => {
        event.preventDefault();
        onOpenMenu({ x: event.clientX, y: event.clientY });
      }}
      onMouseDown={(event) => {
        if (!isRenaming) {
          event.preventDefault();
        }
      }}
      ref={tabRef}
      role="presentation"
    >
      {isRenaming ? (
        <input
          aria-label="Name of the sheet"
          autoComplete="off"
          defaultValue={name}
          onBlur={({ currentTarget }) => onRename(currentTarget.value)}
          onKeyDown={(event) => {
            const { currentTarget, key } = event;

            if (key === 'Enter' || key === 'Escape') {
              // The cells would receive the key
              event.preventDefault();
              onRename(key === 'Enter' ? currentTarget.value : undefined);
            }
          }}
          ref={inputRef}
          size={Math.max(name.length, 6)}
          spellcheck={false}
        />
      ) : (
        <button
          aria-selected={isActive}
          onClick={onSelect}
          onDblClick={onStartRenaming}
          role="tab"
          type="button"
        >
          {name}
        </button>
      )}
      {isActive && !isRenaming && (
        <button
          aria-haspopup="menu"
          aria-label={`Actions on ${name}`}
          className={classes.menuButton}
          onClick={({ currentTarget }) => {
            const { left, top } = currentTarget.getBoundingClientRect();
            onOpenMenu({ x: left, y: top });
          }}
          type="button"
        >
          <FontAwesomeIcon icon={faChevronDown} />
        </button>
      )}
    </div>
  );
};
