import cn from 'classnames';
import {
  type ComponentChildren,
  type FunctionComponent,
  type JSX,
} from 'preact';

import { useToolbar } from '@/platform/hooks/useToolbar';

import classes from './TitleBar.module.css';

const ICONS = {
  close: 'M4 4l8 8M12 4l-8 8',
  maximize:
    'M5.5 3.5h5a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z',
  minimize: 'M3.5 8h9',
  restore:
    'M4.5 5.5h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zM6 2.5h5a2.5 2.5 0 0 1 2.5 2.5v5',
};

export type TitleBarProps = {
  className: string | undefined;
  content: ComponentChildren;
  frozen: boolean;
  maximized: boolean;
  onClose: () => void;
  onMinimise: () => void;
  onMoveStart: (downEvent: PointerEvent) => void;
  onToggleMaximize: () => void;
  showMaximizeButton: boolean;
  title: string;
};

export const TitleBar: FunctionComponent<TitleBarProps> = ({
  className,
  content,
  frozen,
  maximized,
  onClose,
  onMinimise,
  onMoveStart,
  onToggleMaximize,
  showMaximizeButton,
  title,
}) => {
  const { getToolProps, toolbarProps } = useToolbar();
  const { className: toolbarClassName, ...otherToolbarProps } = toolbarProps;

  return (
    <header className={cn(classes.titleBar, toolbarClassName, className)}>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- It is a toolbar */}
      <div
        className={cn(classes.buttons, { [classes.frozen]: frozen })}
        onMouseDown={keepFocus}
        {...otherToolbarProps}
      >
        <button
          aria-label="close"
          className={cn(classes.button, classes.close)}
          onClick={onClose}
          type="button"
          {...getToolProps<HTMLButtonElement>(`closeButton${title}`)}
        >
          {renderIcon('close')}
        </button>
        <button
          aria-label="minimize"
          className={classes.button}
          onClick={onMinimise}
          type="button"
          {...getToolProps<HTMLButtonElement>(`minimizeButton${title}`)}
        >
          {renderIcon('minimize')}
        </button>
        {showMaximizeButton && (
          <button
            aria-label={maximized ? 'restore' : 'maximize'}
            className={classes.button}
            onClick={onToggleMaximize}
            type="button"
            {...getToolProps<HTMLButtonElement>(`toggleMaximizeButton${title}`)}
          >
            {renderIcon(maximized ? 'restore' : 'maximize')}
          </button>
        )}
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <h2
        className={classes.title}
        onDblClick={onToggleMaximize}
        onMouseDown={keepFocus}
        onPointerDown={onMoveStart}
      >
        <span>{title}</span>
      </h2>
      {content !== undefined && (
        <div className={classes.content}>{content}</div>
      )}
    </header>
  );
};

/** Leaves the focus to the content. */
function keepFocus(event: MouseEvent): void {
  event.preventDefault();
}

function renderIcon(name: keyof typeof ICONS): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
      viewBox="0 0 16 16"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
