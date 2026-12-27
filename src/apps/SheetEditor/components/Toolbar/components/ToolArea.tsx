import {
  type ComponentChildren,
  type FunctionComponent,
  type RefObject,
} from 'preact';

import { isTyping } from '@/platform/utils/isTyping';

export type ToolAreaProps = {
  areaRef?: RefObject<HTMLDivElement | null>;
  children: ComponentChildren;
  className: string;
  label: string;
};

/** Leaves the keyboard to the cells. */
export const ToolArea: FunctionComponent<ToolAreaProps> = ({
  areaRef,
  children,
  className,
  label,
}) => (
  <div
    aria-label={label}
    className={className}
    onMouseDown={(event) => {
      if (!isTyping(event)) {
        event.preventDefault();
      }
    }}
    ref={areaRef}
    role="toolbar"
    tabIndex={-1}
  >
    {children}
  </div>
);
