import { OFF } from './getContent';

/** To call before a box to check is created with this value. */
export function checkOption(option: string): void {
  if (option === OFF) {
    throw new Error('“Off” is the value of a group where nothing is chosen.');
  }
  // The other apps do not read the other letters in the same way
  if (!/^[ -~]+$/.test(option)) {
    throw new Error(
      'A button needs a value made of plain letters, digits or signs, without accents.',
    );
  }
}
