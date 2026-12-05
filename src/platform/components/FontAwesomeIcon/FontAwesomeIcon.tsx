import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import cn from 'classnames';
import { type HTMLAttributes, type Ref } from 'preact';

import classes from './FontAwesomeIcon.module.css';

export type FontAwesomeIconProps = Omit<
  HTMLAttributes<SVGSVGElement>,
  'icon'
> & {
  className?: string;
  icon: IconDefinition;
  ref?: Ref<SVGSVGElement>;
};

export const FontAwesomeIcon = ({
  className,
  icon,
  ref,
  ...forwardedProps
}: FontAwesomeIconProps) => {
  const [width, height, , , svgPathData] = icon.icon;
  return (
    <svg
      aria-hidden="true"
      className={cn(classes.icon, className)}
      focusable="false"
      ref={ref}
      role="img"
      viewBox={`0 0 ${width} ${height}`}
      xmlns="http://www.w3.org/2000/svg"
      {...forwardedProps}
    >
      <path d={svgPathData as string} fill="currentColor" />
    </svg>
  );
};
