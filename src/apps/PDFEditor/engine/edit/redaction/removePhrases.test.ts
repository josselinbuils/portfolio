import { describe, expect, it } from 'vitest';

import { removePhrases } from './removePhrases';

describe('removePhrases', () => {
  const phrases = [
    ['John', 'Smith', 'born', 'in', 'Paris'],
    ['contract'],
    ['the', 'report', '1234567'],
    ['one', 'of', 'the', 'best', 'in', 'Li', 'Wu'],
    ['5'],
    ['85000'],
  ];

  it.each([
    ['Letter to John Smith', 'Letter to \u2026'],
    ['JOHN  SMITH, 2020', '\u2026, 2020'],
    ['A trip to Paris', 'A trip to \u2026'],
    ['Contract', '\u2026'],
    ['File 1234567.pdf', 'File \u2026.pdf'],
    ['Li Wu', '\u2026'],
    ['Salary of 85000 euros', 'Salary of \u2026 euros'],
    ['JOHNSMITH_file', '\u2026_file'],
  ])('removes what %s repeats', (text, expected) => {
    expect(removePhrases(text, phrases)).toBe(expected);
  });

  it.each([
    'The end of a report',
    'Born to run',
    'Johnny Smithers',
    'History of the world, 1.5',
    '',
  ])('keeps %s, whose words are only common', (text) => {
    expect(removePhrases(text, phrases)).toBe(text);
  });
});
