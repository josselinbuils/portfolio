/** Removes items from the array itself: the texts of an encrypted file only stay right in the object they are in. */
export function keepItems<Item>(
  items: Item[],
  isKept: (item: Item, index: number) => boolean,
): void {
  let count = 0;

  items.forEach((item, index) => {
    if (isKept(item, index)) {
      items[count++] = item;
    }
  });
  items.length = count;
}
