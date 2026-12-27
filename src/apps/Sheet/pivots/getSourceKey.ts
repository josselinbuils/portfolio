import { type PivotDefinition } from '../types/PivotTable';
import { type OpenedSource } from './openSource';

/** Short text that changes with what a pivot table reads in its source. */
export function getSourceKey(
  { columns, dateGroups, filters, rows, values }: PivotDefinition,
  { names, readColumn, recordCount }: OpenedSource,
): string {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;

  /** Two halves of a number of 53 bits, which is enough to never meet the same one twice. */
  function add(text: string): void {
    for (let index = 0; index < text.length; index++) {
      const code = text.charCodeAt(index);
      first = Math.imul(first ^ code, 2_654_435_761);
      second = Math.imul(second ^ code, 1_597_334_677);
    }
    // Otherwise “ab” and “c” would be the same as “a” and “bc”
    first = Math.imul(first ^ 0x1f, 2_654_435_761);
    second = Math.imul(second ^ 0x1f, 1_597_334_677);
  }

  names.forEach(add);
  add(String(recordCount));

  for (const { name } of [...columns, ...filters, ...rows, ...values]) {
    const group = dateGroups.find((item) => item.name === name);
    const column = readColumn(group?.column ?? name);
    add(column?.format ?? '');
    column?.values.forEach((value) =>
      add(typeof value === 'object' ? value.error : `${typeof value}${value}`),
    );
  }
  return `${first} ${second}`;
}
