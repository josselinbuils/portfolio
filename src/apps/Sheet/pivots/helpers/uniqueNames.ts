/** Adds a number to the names that are already taken, as Excel does. */
export function makeUnique(
  names: readonly string[],
  takenNames: readonly string[] = [],
): string[] {
  const taken = new Set(takenNames.map((name) => name.toLowerCase()));

  return names.map((name) => {
    let uniqueName = name;

    for (let number = 2; taken.has(uniqueName.toLowerCase()); number++) {
      uniqueName = `${name}${number}`;
    }
    taken.add(uniqueName.toLowerCase());
    return uniqueName;
  });
}
