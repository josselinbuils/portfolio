import { type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { useDrawStore } from '../../../tools/draw/useDrawStore';
import { useTextStore } from '../../../tools/text';
import { type Tool } from '../../../tools/tools';
import { hasStroke } from '../helpers/hasStroke';
import classes from '../Toolbar.module.css';
import { Popover } from './Popover';
import { ToolOptions } from './ToolOptions';

const DOT_MAX_PX = 24;

export type OptionsButtonProps = { tool: Tool };

/** Shows the size of what the tool draws, and opens its options. */
export const OptionsButton: FunctionComponent<OptionsButtonProps> = ({
  tool,
}) => {
  const id = useId();
  const fontFamily = useTextStore((state) => state.fontFamily);
  const fontSize = useTextStore((state) => state.fontSize);
  const lineWidth = useDrawStore((state) => state.lineWidth);
  const isText = tool === 'text';
  const dotSize = Math.min(lineWidth, DOT_MAX_PX);

  if (!isText && !hasStroke(tool)) {
    return null;
  }

  return (
    <>
      <button
        aria-label={`Tool options, size: ${isText ? fontSize : lineWidth} px`}
        className={classes.optionsButton}
        popovertarget={id}
        title="Tool options"
        type="button"
      >
        {isText ? (
          <span style={{ fontFamily }}>Aa</span>
        ) : (
          <span
            className={classes.dot}
            style={{ height: dotSize, width: dotSize }}
          />
        )}
        {isText ? fontSize : lineWidth}
      </button>
      <Popover className={classes.optionsPanel} id={id} label="Tool options">
        <ToolOptions tool={tool} />
      </Popover>
    </>
  );
};
