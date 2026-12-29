import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCaretDown } from '@fortawesome/free-solid-svg-icons/faCaretDown';
import cn from 'classnames';
import { type FunctionComponent, type JSX } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { PopoverItem, PopoverMenu } from '../../PopoverMenu/PopoverMenu';
import classes from '../Ribbon.module.css';

export type Tool = {
  className?: string;
  disabled?: boolean;
  icon: IconDefinition | JSX.Element;
  /** Missing when it is not a mode. */
  isActive?: boolean;
  /** Only in the menu of its group, where there are menus. */
  isRare?: boolean;
  label: string;
  onClick: () => void;
  shortcut?: string;
  /** When the label is not enough. */
  title?: string;
};

export type ToolGroupProps = {
  className?: string;
  /** Everything is displayed otherwise. */
  hasMenu: boolean;
  label: string;
  tools: (JSX.Element | Tool)[];
};

export const ToolGroup: FunctionComponent<ToolGroupProps> = ({
  className,
  hasMenu,
  label,
  tools,
}) => {
  const rareTools = tools.filter(
    (tool): tool is Tool => hasMenu && 'isRare' in tool && tool.isRare === true,
  );

  return (
    <div
      aria-label={label}
      className={cn(classes.group, { [classes.spaced]: hasMenu }, className)}
      role="group"
    >
      {tools
        .filter((tool) => !rareTools.includes(tool as Tool))
        .map((tool) =>
          'icon' in tool ? (
            <button
              aria-pressed={tool.isActive}
              className={cn(classes.tool, tool.className)}
              disabled={tool.disabled}
              key={tool.label}
              onClick={tool.onClick}
              title={getTitle(tool)}
              type="button"
            >
              {renderIcon(tool.icon)}
              {tool.label}
            </button>
          ) : (
            tool
          ),
        )}
      {rareTools.length > 0 && (
        <PopoverMenu
          button={<FontAwesomeIcon icon={faCaretDown} />}
          buttonClassName={classes.more}
          className={classes.menu}
          title={`${label}: more tools`}
        >
          {rareTools.map((tool) => (
            <PopoverItem
              detail={tool.shortcut}
              icon={tool.icon}
              isActive={tool.isActive}
              key={tool.label}
              onClick={tool.onClick}
              title={tool.title}
            >
              {tool.label}
            </PopoverItem>
          ))}
        </PopoverMenu>
      )}
    </div>
  );
};

function getTitle({ label, shortcut, title = label }: Tool): string {
  return shortcut ? `${title} (${shortcut})` : title;
}

function renderIcon(icon: Tool['icon']): JSX.Element {
  return 'iconName' in icon ? <FontAwesomeIcon icon={icon} /> : icon;
}
