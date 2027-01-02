/** The name itself when it is free, or else with a number. */
export function getFreeName(name: string, usedNames: string[]): string {
  const [, start, extension] = /^(.*?)((?:\.[^.]*)?)$/s.exec(name)!;
  let freeName = name;

  for (let index = 2; usedNames.includes(freeName); index++) {
    freeName = `${start}-${index}${extension}`;
  }
  return freeName;
}
