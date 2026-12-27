import { type FunctionComponent } from 'preact';

import { OptionsButton } from './components/OptionsButton';
import { ToolButton } from './components/ToolButton';
import { type ToolbarProps } from './Toolbar';
import classes from './Toolbar.module.css';

export type PaletteToolsProps = Pick<ToolbarProps, 'onSetTool' | 'tool'>;

/** What goes next to the colors, with the compact toolbar. */
export const PaletteTools: FunctionComponent<PaletteToolsProps> = ({
  onSetTool,
  tool,
}) => (
  <div className={classes.paletteTools}>
    <OptionsButton tool={tool} />
    <ToolButton
      isActive={tool === 'colorPicker'}
      name="colorPicker"
      onClick={() => onSetTool('colorPicker')}
    />
  </div>
);
