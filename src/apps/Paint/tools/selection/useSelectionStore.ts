import { create } from 'zustand/react';

export type Selection = {
  height: number;
  mask?: Uint8Array; // full-canvas pixel mask (1 = selected) for non-rectangular selections
  outline: string; // SVG path of the contour, in canvas pixels
  width: number;
  x: number;
  y: number;
};

type SelectionState = {
  selection: Selection | null;
};

export const useSelectionStore = create<SelectionState>(() => ({
  selection: null,
}));
