import { faFilter } from '@fortawesome/free-solid-svg-icons/faFilter';
import { faGripVertical } from '@fortawesome/free-solid-svg-icons/faGripVertical';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type ComponentChildren, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from '../PivotPanel.module.css';

export type FieldItemProps = {
  /** What is set for it. */
  children?: ComponentChildren;
  /** Beside its name. */
  control?: ComponentChildren;
  /** Whether only some of its values are kept. */
  isFiltered?: boolean;
  isMoving: boolean;
  isOpen?: boolean;
  /** Whether what is dropped goes above it. */
  isTarget: boolean;
  name: string;
  onDrag: (event: PointerEvent) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  onToggle?: () => void;
};

export const FieldItem: FunctionComponent<FieldItemProps> = ({
  children,
  control,
  isFiltered,
  isMoving,
  isOpen,
  isTarget,
  name,
  onDrag,
  onMove,
  onRemove,
  onToggle,
}) => (
  <li data-moving={isMoving} data-target={isTarget}>
    <div className={classes.field}>
      <button
        aria-label={`Move ${name}`}
        className={classes.grip}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            onMove(event.key === 'ArrowDown' ? 1 : -1);
          }
        }}
        onPointerDown={onDrag}
        title="Drag it, or use the up and down arrows"
        type="button"
      >
        <FontAwesomeIcon icon={faGripVertical} />
      </button>
      {onToggle ? (
        <button
          aria-expanded={isOpen}
          className={classes.name}
          onClick={onToggle}
          title={`Order and values of ${name}`}
          type="button"
        >
          <span>{name}</span>
          {isFiltered && <FontAwesomeIcon icon={faFilter} />}
        </button>
      ) : (
        <span className={classes.name}>{name}</span>
      )}
      {control}
      <button
        aria-label={`Remove ${name}`}
        className={classes.remove}
        onClick={onRemove}
        title="Remove"
        type="button"
      >
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </div>
    {children}
  </li>
);
