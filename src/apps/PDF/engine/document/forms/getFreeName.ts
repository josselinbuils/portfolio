/** The name itself, or with the next free number at its end: “Email”, then “Email 2”. */
export function getFreeName(name: string, names: Iterable<string>): string {
  const takenNames = new Set(names);
  const [, start = `${name} `, last = '1'] =
    /^(.*?)(\d{1,9})$/.exec(name) ?? [];
  let freeName = name;

  for (let index = Number(last) + 1; takenNames.has(freeName); index++) {
    freeName = `${start}${index}`;
  }
  return freeName;
}
