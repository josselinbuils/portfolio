import {
  cloneElement,
  type ComponentChildren,
  type FunctionComponent,
  type VNode,
} from 'preact';
import { Children, type PropsWithChildren } from 'preact/compat';

import { type TooltipProps } from '@/platform/components/Tooltip/Tooltip';

import { useTooltip } from './useTooltip';

export type WithTooltipProps = PropsWithChildren<
  Omit<TooltipProps, 'position'>
>;

type ChildProps = {
  children?: ComponentChildren;
  disabled?: boolean;
  onMouseEnter?: (event: MouseEvent) => void;
  onMouseLeave?: (event: MouseEvent) => void;
};

export const WithTooltip: FunctionComponent<WithTooltipProps> = ({
  children,
  ...tooltipProps
}) => {
  const { hideTooltip, showTooltip, tooltipElement } = useTooltip(tooltipProps);
  // Decorates its single child so that no wrapper element alters the layout
  // eslint-disable-next-line @eslint-react/no-children-only
  const child = Children.only(children) as VNode<ChildProps>;

  if (tooltipElement && child.props.disabled) {
    hideTooltip();
  }

  // eslint-disable-next-line @eslint-react/no-clone-element
  return cloneElement(child, {
    children: (
      <>
        {child.props.children}
        {tooltipElement}
      </>
    ),
    onMouseEnter: (event: MouseEvent) => {
      const target = event.currentTarget as HTMLElement;
      const { height, right: x, y } = target.getBoundingClientRect();
      showTooltip({ position: { x, y: Math.round(y + height / 2) } });
      child.props.onMouseEnter?.(event);
    },
    onMouseLeave: (event: MouseEvent) => {
      hideTooltip();
      child.props.onMouseLeave?.(event);
    },
  });
};
