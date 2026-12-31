import { type Selection } from '../types/Selection';

/** Also the ones of the selected edges and faces. */
export function getSelectedBodyIds(selection: Selection[]): string[] {
  return [
    ...new Set(
      selection.flatMap((item) =>
        item.kind === 'profile' ? [] : [item.bodyId],
      ),
    ),
  ];
}
