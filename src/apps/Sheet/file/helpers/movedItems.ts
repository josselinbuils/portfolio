import { type Sheet, type StructureChange } from '../../types/Workbook';
import { moveAddresses } from './moveXml';

/** Notes or links by address. */
type Items<T> = ReadonlyMap<string, T>;

/** What came to a sheet or left it since the file was opened, apart from the changes of its rows and columns. */
export function findMovedItems<T>(
  items: Items<T>,
  oldItems: Items<T> = new Map<string, T>(),
  changes: readonly StructureChange[] = [],
): { added: [address: string, item: T][]; removed: ReadonlySet<string> } {
  const places = moveAddresses(oldItems, changes);
  const isMoved = (address: string): boolean =>
    items.get(address) !== places.get(address);

  return {
    added: [...items].filter(([address]) => isMoved(address)),
    removed: new Set([...places.keys()].filter(isMoved)),
  };
}

/** Where each item is in the file. */
export function findOrigins<T>(
  sheets: readonly Sheet[],
  getItems: (sheet: Sheet) => Items<T>,
): Map<T, { address: string; sheet: Sheet }> {
  return new Map(
    sheets.flatMap((sheet) =>
      Array.from(getItems(sheet), ([address, item]) => [
        item,
        { address, sheet },
      ]),
    ),
  );
}
