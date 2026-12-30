import { type ComponentChildren, type FunctionComponent } from 'preact';

import { type FeatureType, type FileFormat } from '../types/Feature';
import { type ConstraintType } from '../utils/sketchConstraints';

export type IconName =
  | 'appearance'
  | 'arc'
  | 'circle'
  | 'construction'
  | 'library'
  | 'line'
  | 'measure'
  | 'picture'
  | 'printCheck'
  | 'project'
  | 'projectFile'
  | 'rectangle'
  | 'render'
  | 'section'
  | 'select'
  | 'size'
  | 'spline'
  | 'trim'
  | ConstraintType
  | FeatureType
  | FileFormat;

// The accent color shows what each tool creates or changes
const ACCENT = { fill: 'var(--cad-accent)', fillOpacity: 0.28 };
const ACCENT_LINE = { stroke: 'var(--cad-accent)' };

/** Box whose faces are cut into triangles. */
const MESH =
  'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 3v18M4 16.5l8-4.5 8 4.5';

const ICONS: Record<IconName, ComponentChildren> = {
  '3mf': (
    <>
      <path d="M12 3l8 4.5-8 4.5z" fill="#f0b060" stroke="none" />
      <path d="M12 3L4 7.5l8 4.5z" fill="#5cc3a5" stroke="none" />
      <path d="M4 7.5v9l8-4.5zM12 21v-9l8 4.5z" fill="#6fa4ee" stroke="none" />
      <path d={MESH} strokeWidth="1.1" />
    </>
  ),
  appearance: (
    <>
      <path d="M12 3.5a8.5 8.5 0 010 17z" {...ACCENT} {...ACCENT_LINE} />
      <circle cx="12" cy="12" r="8.5" />
      <path d="M7 10.5A5.5 5.5 0 019.6 7" />
    </>
  ),
  arc: (
    <>
      <path d="M4 18A9.2 9.2 0 0120 14" {...ACCENT_LINE} />
      <circle cx="4" cy="18" fill="currentColor" r="1.3" />
      <circle cx="20" cy="14" fill="currentColor" r="1.3" />
    </>
  ),
  assemble: (
    <>
      <path d="M4 13h5v3h6v-3h5v8H4z" />
      <path d="M9 3h6v6H9z" {...ACCENT} {...ACCENT_LINE} />
      <path d="M12 9v5M10 12.2l2 2 2-2" {...ACCENT_LINE} />
    </>
  ),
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
  coincident: (
    <>
      <path d="M6 3v15h15" />
      <circle
        cx="6"
        cy="18"
        r="3.2"
        {...ACCENT_LINE}
        fill="var(--cad-accent)"
      />
    </>
  ),
  combine: (
    <>
      <circle cx="9" cy="12" r="6" />
      <circle cx="15" cy="12" r="6" />
      <path d="M12 6.8a6 6 0 010 10.4 6 6 0 010-10.4z" {...ACCENT} />
    </>
  ),
  concentric: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  construction: (
    <>
      <path d="M5 19L19 5" {...ACCENT_LINE} strokeDasharray="3.4 3.2" />
      <circle cx="5" cy="19" fill="currentColor" r="1.3" />
      <circle cx="19" cy="5" fill="currentColor" r="1.3" />
    </>
  ),
  cylinder: (
    <>
      <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
      <ellipse cx="12" cy="6" rx="7" ry="3" {...ACCENT} />
    </>
  ),
  deleteBody: (
    <>
      <path
        d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"
        strokeDasharray="2.4 2.4"
        strokeOpacity="0.6"
      />
      <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" {...ACCENT_LINE} strokeWidth="2.6" />
    </>
  ),
  deleteFace: (
    <>
      <path d="M4 20V9l6-5h10v11l-6 5z" />
      <path d="M4 9h10v11M14 9l6-5" />
      <path d="M4 9h10v11H4z" {...ACCENT} />
      <path d="M6.5 12l5 5M11.5 12l-5 5" {...ACCENT_LINE} strokeWidth="2.2" />
    </>
  ),
  equal: <path d="M5 9h14M5 15h14" {...ACCENT_LINE} strokeWidth="2.4" />,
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
  fix: (
    <>
      <rect height="10" rx="1.5" width="14" x="5" y="11" {...ACCENT} />
      <path d="M8 11V7.5a4 4 0 018 0V11" {...ACCENT_LINE} />
    </>
  ),
  hole: (
    <>
      <path d="M7 8H3v12h7v-8zM17 8h4v12h-7v-8z" />
      <path d="M7 8h10l-3 4v8h-4v-8z" {...ACCENT} {...ACCENT_LINE} />
      <path d="M12 2v3" {...ACCENT_LINE} />
    </>
  ),
  hollow: (
    <>
      <path d="M4 7.5V17l8 4 8-4V7.5" />
      <path d="M12 3.5l8 4-8 4-8-4z" />
      <path d="M12 6l3.2 1.6L12 9.2 8.8 7.6z" {...ACCENT} {...ACCENT_LINE} />
      <path d="M12 11.5V21" />
    </>
  ),
  horizontal: (
    <>
      <path d="M4 12h16" {...ACCENT_LINE} strokeWidth="2.4" />
      <path d="M4 8v8M20 8v8" />
    </>
  ),
  import: (
    <>
      <path d="M10.5 11l7-4-7-4-7 4zM17.5 7v4M3.5 7v8l7 4v-8" />
      <path d="M18 14v7M14.5 17.5h7" {...ACCENT_LINE} strokeWidth="2.2" />
    </>
  ),
  library: (
    <>
      <path d="M4 4h16v16H4zM12 4v16M4 12h16" />
      <path d="M12 4h8v8h-8z" {...ACCENT} {...ACCENT_LINE} />
      <circle cx="8" cy="8" r="1.8" />
      <circle cx="16" cy="16" r="1.8" />
      <path d="M6 16h4" />
    </>
  ),
  lid: (
    <>
      <path d="M4 13v6h16v-6" />
      <path d="M6.5 13V9.5h11V13" {...ACCENT_LINE} />
      <path d="M4 9.5V5h16v4.5z" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  line: (
    <>
      <path d="M5 19L19 5" {...ACCENT_LINE} />
      <circle cx="5" cy="19" fill="currentColor" r="1.3" />
      <circle cx="19" cy="5" fill="currentColor" r="1.3" />
    </>
  ),
  measure: (
    <>
      <path d="M2.5 15.5l13-13 6 6-13 13z" {...ACCENT} />
      <path
        d="M6 12l2.5 2.5M9 9l3.5 3.5M12 6l2.5 2.5"
        {...ACCENT_LINE}
        strokeWidth="1.8"
      />
    </>
  ),
  midpoint: (
    <>
      <path d="M3 18h18" />
      <path d="M12 7l5 11H7z" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  mirror: (
    <>
      <path d="M12 2.5v19" strokeDasharray="3 2" />
      <path d="M9 6L3 18h6z" />
      <path d="M15 6l6 12h-6z" {...ACCENT} {...ACCENT_LINE} />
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
  parallel: (
    <>
      <path d="M5 20L13 4" />
      <path d="M11 20l8-16" {...ACCENT_LINE} />
    </>
  ),
  pattern: (
    <>
      <circle cx="12" cy="5" r="2.6" />
      <circle cx="18.7" cy="9.9" r="2.6" {...ACCENT} {...ACCENT_LINE} />
      <circle cx="16.1" cy="17.7" r="2.6" {...ACCENT} {...ACCENT_LINE} />
      <circle cx="7.9" cy="17.7" r="2.6" {...ACCENT} {...ACCENT_LINE} />
      <circle cx="5.3" cy="9.9" r="2.6" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  perpendicular: (
    <>
      <path d="M4 20h16" />
      <path d="M12 20V4" {...ACCENT_LINE} />
      <path d="M12 15h5v5" strokeOpacity="0.6" />
    </>
  ),
  picture: (
    <>
      <rect
        height="15"
        rx="1.5"
        strokeOpacity="0.55"
        width="18"
        x="3"
        y="4.5"
      />
      <path
        d="M6.5 16.5c0-5 2-8.5 5.5-8.5s2.5 3.5 5.5 3.5c0 3.5-2 5-4.5 5z"
        {...ACCENT}
        {...ACCENT_LINE}
      />
    </>
  ),
  printCheck: (
    <>
      <path d="M8.5 3h7v3.5L12 10 8.5 6.5z" />
      <path d="M6 13.5h12V18H6z" {...ACCENT} {...ACCENT_LINE} />
      <path d="M3 21h18" />
    </>
  ),
  project: (
    <>
      <path d="M4 8l8-4.5L20 8l-8 4.5z" strokeOpacity="0.55" />
      <path d="M4 10.5V14M12 15v2M20 10.5V14" strokeDasharray="2 2" />
      <path d="M4 16.5l8 4.5 8-4.5" {...ACCENT_LINE} strokeWidth="2.2" />
    </>
  ),
  projectFile: (
    <>
      <path d="M4 5.5h16M4 18.5h16" strokeOpacity="0.45" />
      <path d="M3 12h3M10 12h4M18 12h3" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="16" cy="12" r="2" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  rectangle: (
    <>
      <rect height="12" width="17" x="3.5" y="6" {...ACCENT} />
      <circle cx="3.5" cy="18" fill="currentColor" r="1.3" />
      <circle cx="20.5" cy="6" fill="currentColor" r="1.3" />
    </>
  ),
  render: (
    <>
      <path d="M3 6.5h4L8.5 4h7L17 6.5h4V20H3z" />
      <circle cx="12" cy="13" r="4" {...ACCENT} {...ACCENT_LINE} />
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
  scale: (
    <>
      <path d="M4 4h16v16H4z" strokeDasharray="2.4 2.4" strokeOpacity="0.6" />
      <path d="M4 12h8v8H4z" {...ACCENT} />
      <path d="M13.5 10.5L18 6M14 6h4v4" {...ACCENT_LINE} />
    </>
  ),
  screw: (
    <>
      <path
        d="M3 13.5h5.5M15.5 13.5H21M3 20.5h5.5M15.5 20.5H21"
        strokeOpacity="0.55"
      />
      <path
        d="M6 3.5h12v5H6zM9.5 8.5h5v11l-2.5 2-2.5-2z"
        {...ACCENT}
        {...ACCENT_LINE}
      />
      <path
        d="M9.5 12.5l5-1.5M9.5 16l5-1.5M9.5 19.5l5-1.5"
        {...ACCENT_LINE}
        strokeWidth="1.1"
      />
    </>
  ),
  section: (
    <>
      <path d="M4 8l8-4.5L20 8v8.5L12 21l-8-4.5z" strokeOpacity="0.55" />
      <path d="M12 3.5L20 8v8.5L12 21z" {...ACCENT} {...ACCENT_LINE} />
      <path d="M12 10l8-1.6M12 15l8-1.6" {...ACCENT_LINE} strokeWidth="1.1" />
    </>
  ),
  select: <path d="M6 3l12.5 9.5-6 .8L9.5 19z" {...ACCENT} />,
  size: (
    <>
      <path d="M4 5v15M20 5v15" />
      <path d="M4 12h16" {...ACCENT_LINE} />
      <path d="M7.5 9L4 12l3.5 3M16.5 9l3.5 3-3.5 3" {...ACCENT_LINE} />
    </>
  ),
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
  spline: (
    <>
      <path d="M4 18C5 7 10 5 12 12s7 5 8-6" {...ACCENT_LINE} />
      <circle cx="4" cy="18" fill="currentColor" r="1.3" />
      <circle cx="12" cy="12" fill="currentColor" r="1.3" />
      <circle cx="20" cy="6" fill="currentColor" r="1.3" />
    </>
  ),
  step: (
    <>
      <path d="M5 7v10c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5V7" />
      <ellipse cx="12" cy="7" rx="7" ry="3.5" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  stl: <path d={MESH} strokeWidth="1.1" />,
  tangent: (
    <>
      <circle cx="11" cy="14" r="6.5" {...ACCENT} />
      <path d="M3 7.5h18" {...ACCENT_LINE} />
    </>
  ),
  thread: (
    <>
      <path d="M8 3h8v18H8z" {...ACCENT} />
      <path d="M6 9l12-3.5M6 14.2l12-3.5M6 19.4l12-3.5" {...ACCENT_LINE} />
    </>
  ),
  trim: (
    <>
      <path d="M8.2 8.2L20 19M8.2 15.8L20 5" />
      <circle cx="6" cy="6" r="3" {...ACCENT} {...ACCENT_LINE} />
      <circle cx="6" cy="18" r="3" {...ACCENT} {...ACCENT_LINE} />
    </>
  ),
  vertical: (
    <>
      <path d="M12 4v16" {...ACCENT_LINE} strokeWidth="2.4" />
      <path d="M8 4h8M8 20h8" />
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
