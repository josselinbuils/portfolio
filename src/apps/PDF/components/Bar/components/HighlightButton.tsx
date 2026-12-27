import { type FunctionComponent } from 'preact';

import { TOOL_KEYS } from '../../../hooks/useShortcuts';
import { type MarkTool, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { isMarkTool, selectTool } from '../../../store/toolActions';
import { formatKeys } from '../../AppMenu/useAppMenu';
import { ColorField } from '../../ColorField/ColorField';
import { Icon } from '../../Icon';
import { MARK_COLORS } from '../../Properties/colors';
import { ToolButton } from '../../ToolButton';
import classes from './HighlightButton.module.css';
import { Popover } from './Popover/Popover';
import { SplitButton } from './SplitButton';

const LABELS: Record<MarkTool, string> = {
  highlight: 'Highlight',
  strikeout: 'Strike out',
  underline: 'Underline',
};

/** Marks the text as the last time, or opens the other marks. */
export const HighlightButton: FunctionComponent = () => {
  const app = usePDFApp();
  const isOpen = usePDFState(({ popover }) => popover === 'highlight');
  const isPressed = usePDFState(({ tool }) => isMarkTool(tool));
  const { mark, marks } = usePDFState(({ styles }) => styles);

  return (
    <SplitButton
      icon={mark}
      isPressed={isPressed}
      keys={TOOL_KEYS[mark]}
      label={LABELS[mark]}
      onClick={() => void selectTool(app, mark)}
    >
      <ToolButton
        aria-expanded={isOpen}
        label="Marks on the text"
        onClick={() =>
          app.setState({ popover: isOpen ? undefined : 'highlight' })
        }
      >
        <Icon name="down" size={13} />
      </ToolButton>
      {isOpen && (
        <Popover
          className={classes.marks}
          label="Marks on the text"
          name="highlight"
          side="left"
        >
          <ColorField
            acceptsOthers={false}
            colors={MARK_COLORS}
            label="Highlight"
            onChange={(color) => {
              app.setState(({ styles }) => ({
                styles: {
                  ...styles,
                  marks: { ...styles.marks, highlight: color },
                },
              }));
              void selectTool(app, 'highlight');
            }}
            value={marks.highlight}
          />
          <hr />
          {(['underline', 'strikeout'] as const).map((tool) => (
            <button
              key={tool}
              onClick={() => void selectTool(app, tool)}
              type="button"
            >
              {LABELS[tool]}
              <kbd>{formatKeys(TOOL_KEYS[tool])}</kbd>
            </button>
          ))}
        </Popover>
      )}
    </SplitButton>
  );
};
