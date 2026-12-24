import { create } from 'zustand/react';

import { type Revision } from '../../types/ToolDescriptor';

export type Selection = {
  dropped?: DroppedContent;
  height: number;
  outline: string; // SVG path of the contour, from the top left corner
  width: number;
  x: number;
  y: number;
};

/** What a move has drawn over the image, valid while the revision is the same. */
type DroppedContent = {
  piece: HTMLCanvasElement;
  revision: Revision;
  under: ImageData;
};

type SelectionState = {
  selection: Selection | null;
};

export const useSelectionStore = create<SelectionState>(() => ({
  selection: null,
}));
