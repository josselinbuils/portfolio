import { type FunctionComponent } from 'preact';
import { useId, useState } from 'preact/hooks';

import { type Tool } from '../../../tools/tools';
import classes from '../Toolbar.module.css';
import { Popover } from './Popover';
import { ToolButton } from './ToolButton';

export type ToolGroupProps = {
  label: string;
  names: Tool[];
  onSetTool: (tool: Tool) => void;
  tool: Tool;
};

/** Gives the last tool used among several ones, then all of them once it is chosen. */
export const ToolGroup: FunctionComponent<ToolGroupProps> = ({
  label,
  names,
  onSetTool,
  tool,
}) => {
  const id = useId();
  const isActive = names.includes(tool);
  const [lastTool, setLastTool] = useState(names[0]);

  if (isActive && tool !== lastTool) {
    setLastTool(tool);
  }

  return (
    <>
      <ToolButton
        className={classes.toolGroup}
        isActive={isActive}
        name={lastTool}
        onClick={(event) => {
          if (!isActive) {
            event.preventDefault();
            onSetTool(lastTool);
          }
        }}
        popovertarget={id}
      />
      <Popover id={id} label={label}>
        {names.map((name) => (
          <ToolButton
            isActive={tool === name}
            key={name}
            name={name}
            onClick={({ currentTarget }) => {
              currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
              onSetTool(name);
            }}
          />
        ))}
      </Popover>
    </>
  );
};
