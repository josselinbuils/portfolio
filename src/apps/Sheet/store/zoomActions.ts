import { getActiveSheet } from './documentActions';
import { type SheetState, useSheetStore } from './useSheetStore';

export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const ZOOM_MAX = Math.max(...ZOOM_LEVELS);
const ZOOM_MIN = Math.min(...ZOOM_LEVELS);

const { getState, setState } = useSheetStore;

/** Of the current sheet. */
export function getZoom(state: SheetState): number {
  return limit(
    state.zooms.get(state.sheetId) ?? getActiveSheet(state).zoom ?? 1,
  );
}

export function setZoom(zoom: number): void {
  const { sheetId, zooms } = getState();

  setState({ zooms: new Map(zooms).set(sheetId, limit(zoom)) });
}

/** Goes to the next level, in a direction. */
export function stepZoom(step: -1 | 1): void {
  const zoom = getZoom(getState());
  const level =
    step > 0
      ? ZOOM_LEVELS.find((item) => item > zoom + 0.005)
      : ZOOM_LEVELS.findLast((item) => item < zoom - 0.005);

  setZoom(level ?? zoom);
}

function limit(zoom: number): number {
  return Math.min(Math.max(zoom, ZOOM_MIN), ZOOM_MAX);
}
