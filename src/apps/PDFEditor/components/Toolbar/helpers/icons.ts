import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

export const ARROW_ICON = createIcon(
  'M14.6 1.4v6.2h-1.8V4.5L2.7 14.6 1.4 13.3 11.5 3.2H8.4V1.4z',
);
export const ELLIPSE_ICON = createIcon(
  'M8 2.6c4 0 7.2 2.4 7.2 5.4S12 13.4 8 13.4.8 11 .8 8 4 2.6 8 2.6zm0 1.7C4.9 4.3 2.5 6 2.5 8s2.4 3.7 5.5 3.7 5.5-1.7 5.5-3.7S11.1 4.3 8 4.3z',
);
/** A box with the caret of a text. */
export const FIELD_ICON = createIcon(
  'M1 3h14v10H1zm1.7 1.7v6.6h10.6V4.7zM4.2 5.9h1.4v4.2H4.2z',
);
export const LINE_ICON = createIcon('M13.3 1.4l1.3 1.3L2.7 14.6l-1.3-1.3z');
export const RECTANGLE_ICON = createIcon('M1 3h14v10H1zm1.7 1.7v6.6h10.6V4.7z');
export const REDACT_ICON = createIcon(
  'M1 1.4h14v1.3H1zM1 5h14v6H1zM1 13.3h9v1.3H1z',
);

/** From a path in a square of 16. */
function createIcon(path: string): IconDefinition {
  return {
    icon: [16, 16, [], '', path],
    iconName: 'pdf-editor',
    prefix: 'fas',
  } as unknown as IconDefinition;
}
