import { getAddress } from '../../formulas/addresses';
import { type Sheet } from '../../types/Workbook';
import { type CellChange } from '../utils/cells';

/** @throws when cells that would move have a note or a link, which the file keeps at their address. */
export function checkAttachments(
  { comments, links }: Sheet,
  changes: readonly CellChange[],
): void {
  if (
    changes.some(({ position }) => {
      const address = getAddress(position);

      return comments.has(address) || links.has(address);
    })
  ) {
    throw new Error('Cells with a note or a link cannot be moved or sorted.');
  }
}
