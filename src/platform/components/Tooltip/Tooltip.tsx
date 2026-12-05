import cn from 'classnames';
import { type CSSProperties, type JSX, type Ref } from 'preact';

import { ROOT_FONT_SIZE_PX } from '@/platform/constants';
import { type Position } from '@/platform/interfaces/Position';

import classes from './Tooltip.module.css';

export type TooltipProps = {
  className?: string;
  position: Position<number>;
  ref?: Ref<HTMLDivElement>;
  relativePosition?: 'bottom-right' | 'right';
  style?: CSSProperties;
  title: JSX.Element | string;
};

export const Tooltip = ({
  className,
  position,
  ref,
  relativePosition = 'right',
  style,
  title,
}: TooltipProps) => {
  const { x, y } = position;

  return (
    <div
      className={cn(classes.tooltip, classes[relativePosition], className)}
      ref={ref}
      style={{
        // CSSProperties is a plain object, only typed as iterable as it
        // mirrors CSSStyleDeclaration
        // eslint-disable-next-line @typescript-eslint/no-misused-spread
        ...style,
        left: `${x / ROOT_FONT_SIZE_PX}rem`,
        top: `${y / ROOT_FONT_SIZE_PX}rem`,
      }}
    >
      {title}
    </div>
  );
};
