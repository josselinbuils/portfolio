import { type ComponentChildren, type FunctionComponent } from 'preact';

import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { ToolButton, type ToolButtonProps } from '../../ToolButton';
import { Popover, type PopoverProps } from './Popover/Popover';

export type PopoverButtonProps = Pick<PopoverProps, 'name'> &
  Pick<ToolButtonProps, 'className' | 'hasChevron' | 'icon' | 'label'> & {
    /** What the popover shows. */
    content: ComponentChildren;
  };

export const PopoverButton: FunctionComponent<PopoverButtonProps> = ({
  children,
  content,
  label,
  name,
  ...buttonProps
}) => {
  const app = usePDFApp();
  const isOpen = usePDFState(({ popover }) => popover === name);

  return (
    <div>
      <ToolButton
        {...buttonProps}
        aria-expanded={isOpen}
        label={label}
        onClick={() => app.setState({ popover: isOpen ? undefined : name })}
      >
        {children}
      </ToolButton>
      {isOpen && (
        <Popover label={label} name={name}>
          {content}
        </Popover>
      )}
    </div>
  );
};
