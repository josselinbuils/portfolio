import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** What a tool does with a pointer until its release. */
export type Gesture = {
  /** The image, the overlay and the selection are already put back. */
  cancel?: () => void;
  end?: (event: PointerEvent) => void;
  move?: (event: PointerEvent) => void;
};

/** Identifies a state of the image: a new object replaces it at each change. */
export type Revision = object;

export type ToolDescriptor = {
  deleteContent?: (data: ToolListenerData) => void; // of the selection
  description: string;
  dragsSelection?: true;
  icon: IconDefinition;
  name: string;
  onDeactivate?: (data: ToolListenerData) => void;
  onPointerDown: (
    event: PointerEvent,
    data: ToolListenerData,
  ) => Gesture | undefined;
  shortcuts?: readonly {
    description: string;
    handler: (event: KeyboardEvent, data: ToolListenerData) => void | false;
    keyStr: string;
  }[];
  /** The other tools wait for a finger to move or to be lifted. */
  startsAtOnce?: true;
};

export type ToolListenerData = {
  getRevision: () => Revision;
  mainCanvas: HTMLCanvasElement;
  overlayCanvas: HTMLCanvasElement;
  snapshot: () => void;
  viewportElement: HTMLDivElement;
};
