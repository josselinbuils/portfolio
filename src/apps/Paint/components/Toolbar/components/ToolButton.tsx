import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import cn from 'classnames';
import { type FunctionComponent, type TargetedMouseEvent } from 'preact';

import { type Tool, tools } from '../../../tools/tools';
import classes from '../Toolbar.module.css';

export type ToolButtonProps = {
  className?: string;
  isActive: boolean;
  name: Tool;
  onClick: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
  /** Id of what the button opens. */
  popovertarget?: string;
};

export const ToolButton: FunctionComponent<ToolButtonProps> = ({
  className,
  isActive,
  name,
  ...buttonProps
}) => {
  const { description, icon } = tools.find((tool) => tool.name === name)!;

  return (
    <button
      aria-label={description}
      aria-pressed={isActive}
      className={cn(classes.tool, { [classes.active]: isActive }, className)}
      title={description}
      type="button"
      {...buttonProps}
    >
      <FontAwesomeIcon className={classes[`${name}Icon`]} icon={icon} />
    </button>
  );
};
