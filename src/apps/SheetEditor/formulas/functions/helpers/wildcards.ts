import { spend } from '../../helpers/budget';

const ANY = Symbol('any character');
const MANY = Symbol('any number of characters');

/** Characters of a pattern, in lowercase, where ? and * are wildcards unless they follow ~. */
type Pattern = readonly (string | symbol)[];

/** Tells whether a whole text matches a pattern, whatever the case. */
export function createMatcher(pattern: string): (text: string) => boolean {
  const characters = parsePattern(pattern);

  return (text) => match(text.toLowerCase(), characters, 0) === 'whole';
}

/** Index of the first place that matches a pattern, whatever the case, -1 if there is none. */
export function findPattern(
  text: string,
  pattern: string,
  start: number,
): number {
  const lowerText = text.toLowerCase();

  if (!hasWildcard(pattern)) {
    return lowerText.indexOf(pattern.toLowerCase(), start);
  }
  const characters = [...parsePattern(pattern), MANY];

  for (let index = start; index <= lowerText.length; index++) {
    const result = match(lowerText, characters, index);

    if (result === 'whole') {
      return index;
    }
    // What follows a star would have been found from here if it was further
    if (result === 'start') {
      break;
    }
  }
  return -1;
}

export function hasWildcard(text: string): boolean {
  return /[*?~]/.test(text);
}

/**
 * Whether a text matches the whole pattern, only its start up to a star, or nothing.
 * Only comes back to the last star, unlike a regular expression, which could take forever.
 */
function match(
  text: string,
  pattern: Pattern,
  start: number,
): 'none' | 'start' | 'whole' {
  let index = start;
  let patternIndex = 0;
  let starIndex = -1;
  let starEnd = 0;

  while (index < text.length) {
    const character = pattern.at(patternIndex);
    spend(1);

    if (character === ANY || character === text[index]) {
      index++;
      patternIndex++;
    } else if (character === MANY) {
      if (patternIndex === pattern.length - 1) {
        return 'whole';
      }
      starIndex = patternIndex++;
      starEnd = index;
    } else if (starIndex >= 0) {
      patternIndex = starIndex + 1;
      index = ++starEnd;
    } else {
      return 'none';
    }
  }
  if (pattern.slice(patternIndex).every((character) => character === MANY)) {
    return 'whole';
  }
  return starIndex >= 0 ? 'start' : 'none';
}

function parsePattern(text: string): Pattern {
  return [...text.toLowerCase().matchAll(/~([*?~])|([\s\S])/g)].map(
    ([, escaped, character]) => {
      if (escaped) {
        return escaped;
      }
      if (character === '*') {
        return MANY;
      }
      return character === '?' ? ANY : character;
    },
  );
}
