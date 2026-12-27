import { parseAddress } from '../../formulas/addresses';
import { type Range, type Sheet } from '../../types/Workbook';
import { isInRange } from '../utils/ranges';

/** @throws when cells that would move have a link that cannot follow them. */
export function checkAttachments({ links }: Sheet, range: Range): void {
  for (const [address, { isLarge }] of links) {
    const position = parseAddress(address);

    if (isLarge && position && isInRange(range, position)) {
      throw new Error(
        'These cells cannot be moved or sorted, as their link covers too many cells.',
      );
    }
  }
}
