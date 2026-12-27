import { type PDFState } from '../store/PDFApp';
import { getRedactions } from './getRedactions';

/** Whether something would be lost without saving, with the areas that are only marked. */
export function hasChanges(state: PDFState): boolean {
  return (
    state.isChanged ||
    state.typing?.hasChanged === true ||
    getRedactions(state).length > 0
  );
}
