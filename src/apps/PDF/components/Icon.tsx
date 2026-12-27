import { type FunctionComponent } from 'preact';

/** Strokes in a square of 24. */
const PATHS = {
  arrow: 'M5.5 18.5l13-13M10 5.5h8.5V14',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  down: 'M8 10.5l4 4 4-4',
  draw: 'M4 17c2.5-9 6-9.5 6-4.5s3 5 5-1 3.5-3.5 5-1.5',
  ellipse: 'M12 6c4.7 0 8.5 2.7 8.5 6s-3.8 6-8.5 6-8.5-2.7-8.5-6 3.8-6 8.5-6',
  field: 'M3.5 7.5h17v9h-17zM7 10.2v3.6',
  highlight: 'M4.5 20h7M8.7 16.8l-2-2 1-2.3L15.5 4.7l4 4-7.8 7.8z',
  left: 'M14 7l-5 5 5 5',
  line: 'M5.5 18.5l13-13',
  minus: 'M7 12h10',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  note: 'M5 5h14v9.5l-4.5 4.5H5zM14.5 19v-4.5H19',
  picture: 'M4 5.5h16v13H4zM4 15.5l4.5-4.5 4 4 2.5-2.5 5 4.5M15.5 9h.01',
  plus: 'M7 12h10M12 7v10',
  rectangle: 'M4 6.5h16v11H4z',
  redact: 'M4 6.5h16M4 17.5h9M4 10.3h16v3.4H4zM5 12h14',
  redo: 'M15.5 6.5l4 4-4 4M19.5 10.5H10a4.5 4.5 0 0 0 0 9h2',
  save: 'M12 4.5v10M8 11l4 4 4-4M5 19.5h14',
  search: 'M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12M15 15l5 5',
  select: 'M6.5 4.5l11.5 6.7-5 1.5-2.3 4.8z',
  settings:
    'M4 8h8.5M17.5 8H20M4 16h2.5M11.5 16H20M15 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M9 13.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5',
  shapes: 'M4.5 11h8v8h-8zM9.5 8a5 5 0 1 1 5.5 6.5',
  sidebar: 'M4 5.5h16v13H4zM9.5 5.5v13',
  sign: 'M4 19.5h16M5 14.5c4-1 8-9 6-10s-3 6-2 9 3 1 4-1 2 2 3 2 2-1 3-1.5',
  strikeout:
    'M4 12h16M16 7.5C15.5 6 14 5 12 5c-2.5 0-4.2 1.3-4.2 3.3 0 1 .4 1.8 1.2 2.4M8 16.5C8.5 18 10 19 12 19c2.5 0 4.2-1.3 4.2-3.3 0-.6-.1-1.1-.4-1.5',
  text: 'M6 7V5.5h12V7M12 5.5v13M9.5 18.5h5',
  toBack: 'M12 4.5v9.5M8 10.5l4 4 4-4M5 19h14',
  toBackward: 'M12 5.5v13M7.5 14l4.5 4.5 4.5-4.5',
  toForward: 'M12 18.5v-13M7.5 10L12 5.5l4.5 4.5',
  toFront: 'M12 19.5V10M8 13.5l4-4 4 4M5 5h14',
  trash:
    'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.3 10.5v5.5M13.7 10.5v5.5',
  turnLeft: 'M6 4.5V9h4.5M6.3 8.8a7.2 7.2 0 1 1-1.2 5.2',
  turnRight: 'M18 4.5V9h-4.5M17.7 8.8a7.2 7.2 0 1 0 1.2 5.2',
  underline: 'M7.5 5v6a4.5 4.5 0 0 0 9 0V5M5.5 19.5h13',
  undo: 'M8.5 6.5l-4 4 4 4M4.5 10.5H14a4.5 4.5 0 0 1 0 9h-2',
  up: 'M8 13.5l4-4 4 4',
};

export type IconName = keyof typeof PATHS;

export type IconProps = {
  name: IconName;
  /** In tenths of a rem. */
  size?: number;
};

export const Icon: FunctionComponent<IconProps> = ({ name, size = 20 }) => (
  <svg
    aria-hidden
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth={name === 'more' ? 2.8 : 1.6}
    style={{
      flex: 'none',
      height: `${size / 10}rem`,
      width: `${size / 10}rem`,
    }}
    viewBox="0 0 24 24"
  >
    <path d={PATHS[name]} />
  </svg>
);
