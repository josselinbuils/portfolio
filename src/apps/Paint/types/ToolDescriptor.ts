import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** Identifies a state of the image: a new object replaces it at each change. */
export type Revision = object;

export type ToolDescriptor = {
  deleteContent?: (data: ToolListenerData) => void; // of the selection
  description: string;
  dragsSelection?: true;
  icon: IconDefinition;
  name: string;
  onDeactivate?: (data: ToolListenerData) => void;
  onMouseDown: (event: MouseEvent, data: ToolListenerData) => void;
  shortcuts?: readonly {
    description: string;
    handler: (event: KeyboardEvent, data: ToolListenerData) => void | false;
    keyStr: string;
  }[];
};

export type ToolListenerData = {
  getRevision: () => Revision;
  mainCanvas: HTMLCanvasElement;
  overlayCanvas: HTMLCanvasElement;
  snapshot: () => void;
  viewportElement: HTMLDivElement;
};
