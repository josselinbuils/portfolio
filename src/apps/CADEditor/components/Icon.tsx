import { type ComponentChildren, type FunctionComponent } from 'preact';

import { type FeatureType } from '../types/Feature';

export type IconName =
  | 'circle'
  | 'polyline'
  | 'rectangle'
  | 'select'
  | Exclude<FeatureType, 'import'>;

// The accent color shows what each tool creates or changes
const ACCENT = { fill: 'var(--cad-accent)', fillOpacity: 0.28 };
const ACCENT_LINE = { stroke: 'var(--cad-accent)' };

const ICONS: Record<IconName, ComponentChildren> = {
  box: (
    <>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="M12 3l8 4.5-8 4.5-8-4.5z" {...ACCENT} />
      <path d="M12 12v9" />
    </>
  ),
  chamfer: (
    <>
      <path d="M4 20V4h6l10 10v6z" />
      <path d="M10 4l10 10" {...ACCENT_LINE} strokeWidth="2.6" />
      <path d="M14 4h6v6" strokeDasharray="2 2.4" strokeOpacity="0.6" />
    </>
  ),
  circle: (
    <>
      <circle cx="12" cy="12" r="8.5" {...ACCENT} />
      <path d="M12 12l6-6" />
      <circle cx="12" cy="12" fill="currentColor" r="1" />
    </>
  ),
  combine: (
    <>
      <circle cx="9" cy="12" r="6" />
      <circle cx="15" cy="12" r="6" />
      <path d="M12 6.8a6 6 0 010 10.4 6 6 0 010-10.4z" {...ACCENT} />
    </>
  ),
  cylinder: (
    <>
      <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
      <ellipse cx="12" cy="6" rx="7" ry="3" {...ACCENT} />
    </>
  ),
  extrude: (
    <>
      <path d="M12 12l8 3.5-8 4.5-8-4.5z" {...ACCENT} />
      <path d="M12 13V3" {...ACCENT_LINE} />
      <path d="M8.5 6.5L12 3l3.5 3.5" {...ACCENT_LINE} />
      <path d="M4 15.5v-5M20 15.5v-5" strokeDasharray="2 2" />
    </>
  ),
  fillet: (
    <>
      <path d="M4 20V4h5c6 0 11 5 11 11v5z" />
      <path d="M9 4c6 0 11 5 11 11" {...ACCENT_LINE} strokeWidth="2.6" />
      <path d="M14 4h6v6" strokeDasharray="2 2.4" strokeOpacity="0.6" />
    </>
  ),
  move: (
    <>
      <path d="M12 3v18M3 12h18" />
      <path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5" />
      <path d="M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5" />
      <rect height="5" width="5" x="9.5" y="9.5" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  polyline: (
    <>
      <path d="M4 18L8 6l7 5 5-6v13z" {...ACCENT} />
      <circle cx="4" cy="18" fill="currentColor" r="1.3" />
      <circle cx="8" cy="6" fill="currentColor" r="1.3" />
      <circle cx="15" cy="11" fill="currentColor" r="1.3" />
      <circle cx="20" cy="5" fill="currentColor" r="1.3" />
    </>
  ),
  rectangle: (
    <>
      <rect height="12" width="17" x="3.5" y="6" {...ACCENT} />
      <circle cx="3.5" cy="18" fill="currentColor" r="1.3" />
      <circle cx="20.5" cy="6" fill="currentColor" r="1.3" />
    </>
  ),
  revolve: (
    <>
      <path d="M12 2v20" strokeDasharray="3 2" />
      <path d="M14.5 7h5v8h-5z" {...ACCENT} />
      <path
        d="M17 18.5c-1 1.2-2.9 2-5 2-4.5 0-8-2.5-8-5.5 0-2 1.7-3.8 4.2-4.7"
        {...ACCENT_LINE}
      />
      <path d="M5.5 8.8l3 1.3-1.2 3" {...ACCENT_LINE} />
    </>
  ),
  select: <path d="M6 3l12.5 9.5-6 .8L9.5 19z" {...ACCENT} />,
  sketch: (
    <>
      <path d="M3 17l6-11h12l-6 11z" {...ACCENT} />
      <path d="M12.5 13.5l6-9 2.5 1.7-6 9-3 1.3z" fill="var(--cad-bg)" />
      <path d="M3 21h13" />
    </>
  ),
  sphere: (
    <>
      <circle cx="12" cy="12" r="9" {...ACCENT} />
      <path d="M3 12c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4" />
      <path
        d="M3 12c0-1.9 4-3.4 9-3.4s9 1.5 9 3.4"
        strokeDasharray="2 2"
        strokeOpacity="0.6"
      />
    </>
  ),
};

export const Icon: FunctionComponent<{ name: IconName }> = ({ name }) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="1em"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.5"
    viewBox="0 0 24 24"
    width="1em"
  >
    {ICONS[name]}
  </svg>
);
