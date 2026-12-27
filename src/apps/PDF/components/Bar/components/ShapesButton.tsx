import { type FunctionComponent } from 'preact';

import { TOOL_KEYS } from '../../../hooks/useShortcuts';
import { type ShapeTool, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { isShapeTool, selectTool } from '../../../store/toolActions';
import { MenuButton } from '../../AppMenu/MenuButton';
import { type AppMenuItem } from '../../AppMenu/useAppMenu';
import { Icon } from '../../Icon';
import { SplitButton } from './SplitButton';

const SHAPES: { label: string; tool: ShapeTool }[] = [
  { label: 'Line', tool: 'line' },
  { label: 'Arrow', tool: 'arrow' },
  { label: 'Rectangle', tool: 'rectangle' },
  { label: 'Ellipse', tool: 'ellipse' },
];

/** Draws the last shape again, or opens the list of them. */
export const ShapesButton: FunctionComponent = () => {
  const app = usePDFApp();
  const isPressed = usePDFState(({ tool }) => isShapeTool(tool));
  const last = usePDFState(({ styles }) => styles.shape);
  const shape = SHAPES.find(({ tool }) => tool === last);
  const menuProps = {
    getItems: (): AppMenuItem[] =>
      SHAPES.map(({ label, tool }) => ({
        keys: TOOL_KEYS[tool],
        label,
        onClick: () => void selectTool(app, tool),
      })),
    label: 'Shapes',
    width: 150,
  };

  return shape ? (
    <SplitButton
      icon={shape.tool}
      isPressed={isPressed}
      keys={TOOL_KEYS[shape.tool]}
      label={shape.label}
      onClick={() => void selectTool(app, shape.tool)}
    >
      <MenuButton {...menuProps}>
        <Icon name="down" size={13} />
      </MenuButton>
    </SplitButton>
  ) : (
    <MenuButton {...menuProps} hasChevron icon="shapes" />
  );
};
