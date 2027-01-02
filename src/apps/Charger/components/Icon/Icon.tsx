import { type ComponentChildren, type FunctionComponent } from 'preact';

import classes from './Icon.module.css';

const SHAPES = {
  back: <path d="M14 6l-6 6 6 6" />,
  // Seen from the front, with its two round lights
  car: (
    <>
      <path d="M5 11l1.8-4.6A2 2 0 0 1 8.7 5h6.6a2 2 0 0 1 1.9 1.4L19 11M4 11h16v6H4zM6 17v2M18 17v2" />
      <circle cx="8" cy="14" r="1.4" />
      <circle cx="16" cy="14" r="1.4" />
    </>
  ),
  charger: <path d="M6 3h12v18H6zM12.5 7l-3 5h5l-3 5" />,
  dashboard: <path d="M4 17a8.5 8.5 0 1 1 16 0M12 15l4-5" />,
  download: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  link: (
    <>
      <path d="M4 10a12 12 0 0 1 16 0M7 13.5a7.5 7.5 0 0 1 10 0" />
      <circle cx="12" cy="18" r="1.2" />
    </>
  ),
  log: <path d="M5 6h14M5 12h14M5 18h9" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M16 16l4 4" />
    </>
  ),
  voltage: <path d="M3 12h3l3-7 5 14 3-7h4" />,
  warning: <path d="M12 4l9 16H3zM12 10v4M12 17v.1" />,
  weeks: <path d="M4 6h16v14H4zM4 10h16M8 4v4M16 4v4M7 14h5M10 17h6" />,
} satisfies Record<string, ComponentChildren>;

export type IconName = keyof typeof SHAPES;

export const Icon: FunctionComponent<{ name: IconName }> = ({ name }) => (
  <svg aria-hidden="true" className={classes.icon} viewBox="0 0 24 24">
    {SHAPES[name]}
  </svg>
);
