import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faAdjust } from '@fortawesome/free-solid-svg-icons/faAdjust';
import { faArrowsAlt } from '@fortawesome/free-solid-svg-icons/faArrowsAlt';
import { faArrowsUpDown } from '@fortawesome/free-solid-svg-icons/faArrowsUpDown';
import { faRuler } from '@fortawesome/free-solid-svg-icons/faRuler';
import { faSearch } from '@fortawesome/free-solid-svg-icons/faSearch';
import { faSyncAlt } from '@fortawesome/free-solid-svg-icons/faSyncAlt';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import { type MouseTool } from '../../../interfaces/MouseTool';
import { type Viewport } from '../../../models/Viewport';
import classes from './Toolbox.module.css';

const BUTTON_HINTS: Partial<Record<MouseTool, string>> = {
  paging: 'Wheel',
  pan: 'Middle',
};

const TOOLS: {
  icon: IconDefinition;
  isAvailable?: (viewport: Viewport) => boolean;
  /** Two fingers do it with any tool. */
  isForMouse?: boolean;
  label: string;
  shortcut: string;
  tool: MouseTool;
}[] = [
  {
    icon: faArrowsUpDown,
    isAvailable: (viewport) =>
      viewport.dataset.frames.length > 1 && !viewport.is3D(),
    label: 'Scroll slices',
    shortcut: 'S',
    tool: 'paging',
  },
  {
    icon: faSyncAlt,
    isAvailable: (viewport) =>
      viewport.dataset.is3D && viewport.viewType !== 'native',
    label: 'Rotate',
    shortcut: 'R',
    tool: 'rotate',
  },
  {
    icon: faAdjust,
    isAvailable: (viewport) => !viewport.is3D(),
    label: 'Contrast',
    shortcut: 'C',
    tool: 'windowing',
  },
  {
    icon: faRuler,
    isAvailable: (viewport) => !viewport.is3D(),
    label: 'Measure',
    shortcut: 'M',
    tool: 'measure',
  },
  {
    icon: faArrowsAlt,
    isForMouse: true,
    label: 'Pan',
    shortcut: 'P',
    tool: 'pan',
  },
  {
    icon: faSearch,
    isForMouse: true,
    label: 'Zoom',
    shortcut: 'Z',
    tool: 'zoom',
  },
];

export type ToolboxProps = {
  active: boolean;
  className: string;
  /** Without any text. */
  isCompact?: boolean;
  left: MouseTool;
  onSelect: (tools: { left: MouseTool } | { right: MouseTool }) => void;
  right: MouseTool;
  viewport: Viewport;
};

export const Toolbox: FunctionComponent<ToolboxProps> = ({
  active,
  className,
  isCompact,
  left,
  onSelect,
  right,
  viewport,
}) => {
  const tools = TOOLS.filter(
    ({ isAvailable }) => isAvailable?.(viewport) ?? true,
  );

  useKeyMap(
    Object.fromEntries(
      tools.map(({ shortcut, tool }) => [
        shortcut,
        () => onSelect({ left: tool }),
      ]),
    ),
    active,
  );

  return (
    <div
      aria-label="Tools"
      className={cn(className, {
        // The only tool left would be the current one
        [classes.forMouse]: isCompact && viewport.is3D(),
      })}
      role="group"
    >
      {tools.map(({ icon, isForMouse, label, shortcut, tool }) => {
        const hint = tool === right ? 'Right' : BUTTON_HINTS[tool];

        return (
          <button
            aria-keyshortcuts={shortcut}
            aria-label={label}
            aria-pressed={tool === left}
            className={cn({
              [classes.forMouse]: isCompact && isForMouse,
            })}
            key={tool}
            onClick={() => onSelect({ left: tool })}
            onContextMenu={(event) => {
              event.preventDefault();
              onSelect({ right: tool });
            }}
            title={`${label} (${shortcut}${isCompact && hint ? `, ${hint.toLowerCase()}` : ''}), right click to use it with the right button`}
            type="button"
          >
            <FontAwesomeIcon icon={icon} />
            {!isCompact && (
              <>
                <span>{label}</span>
                <span className={classes.hint}>{hint ?? shortcut}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
};
