import { type FunctionComponent } from 'preact';

import { createMenu } from '@/platform/components/Menu/createMenu';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { TOOL_KEYS } from '../../../hooks/useShortcuts';
import { setNewField } from '../../../store/formActions';
import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { selectTool } from '../../../store/toolActions';
import { FIELD_KINDS } from '../../../utils/fieldKinds';
import { ToolButton } from '../../ToolButton';
import { FIELD_ICON } from '../helpers/icons';

export type FieldButtonProps = { isOpen: boolean };

/** Chooses the kind of the next field. The key takes the last one again. */
export const FieldButton: FunctionComponent<FieldButtonProps> = ({
  isOpen,
}) => {
  const app = usePDFApp();
  const isPressed = usePDFState(({ tool }) => isOpen && tool === 'field');
  const { isMenuDisplayed, menuElement, showMenu } = useMenu();

  return (
    <>
      <ToolButton
        aria-expanded={isMenuDisplayed}
        aria-haspopup="menu"
        disabled={!isOpen}
        icon={FIELD_ICON}
        isPressed={isPressed}
        keys={TOOL_KEYS.field}
        label="Form field"
        onClick={({ currentTarget }) => {
          const { bottom, left } = currentTarget.getBoundingClientRect();

          showMenu(
            createMenu(
              FIELD_KINDS.map(({ label, value }) => ({
                onClick: async () => {
                  setNewField(app, { type: value });
                  await selectTool(app, 'field');
                  app.viewer.current?.focus();
                },
                title: label,
              })),
              { x: left, y: bottom + 4 },
            ),
          );
        }}
      />
      {menuElement}
    </>
  );
};
