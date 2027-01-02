import {
  cloneElement,
  type ComponentChildren,
  type FunctionComponent,
  type VNode,
} from 'preact';
import { Children, type PropsWithChildren } from 'preact/compat';
import { useEffect } from 'preact/hooks';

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
  // oxlint-disable-next-line @eslint-react/no-children-only
  const child = Children.only(children) as VNode<ChildProps>;
  const isShown = tooltipElement !== null;

  useEffect(() => {
    if (!isShown) {
      return;
    }
    // It would not follow what it describes
    const hideOnScroll = ({ target }: Event) => {
      if (target instanceof Element && target.matches(':hover')) {
        hideTooltip();
      }
    };
    document.addEventListener('scroll', hideOnScroll, true);

    return () => document.removeEventListener('scroll', hideOnScroll, true);
  }, [hideTooltip, isShown]);

  if (tooltipElement && child.props.disabled) {
    hideTooltip();
  }

  // oxlint-disable-next-line @eslint-react/no-clone-element
  return cloneElement(child, {
    children: (
      <>
        {child.props.children}
        {tooltipElement}
      </>
    ),
    onMouseEnter: (event: MouseEvent) => {
      const target = event.currentTarget as HTMLElement;
      const { height, left, right, top } = target.getBoundingClientRect();
      showTooltip({
        position:
          tooltipProps.relativePosition === 'top'
            ? { x: Math.max(left, 0), y: top }
            : { x: right, y: Math.round(top + height / 2) },
      });
      child.props.onMouseEnter?.(event);
    },
    onMouseLeave: (event: MouseEvent) => {
      hideTooltip();
      child.props.onMouseLeave?.(event);
    },
  });
};
