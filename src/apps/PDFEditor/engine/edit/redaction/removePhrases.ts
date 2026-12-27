import { splitWords, UNSPACED_LETTER } from './splitWords';

/** Words one after the other, to compare without what separates them. */
type Phrase = {
  /** Where each word ends in the letters. */
  ends: Set<number>;
  letters: string;
  /** Where each word starts in the letters. */
  starts: number[];
  words: string[];
};

/** What takes the place of the removed words. */
const ELLIPSIS = '\u2026';
const CAPITALIZED = /^\p{Lu}/u;
/** Of the letters of some words, below which they can be anywhere, such as "of the". */
const MIN_PART_LENGTH = 10;
/** Same, for the whole of a phrase. */
const MIN_PHRASE_LENGTH = 3;
/** Of a number, even when it is cut in groups. */
const MIN_DIGITS = 5;
/** What a character written without spaces counts for, as it says more than a letter. */
const UNSPACED_LETTER_LENGTH = 2.5;
/** A name, that tells something even alone. */
const NAME = /^(?=.*\p{Lu})[\p{L}\p{N}]{4,}$/u;

const indexes = new WeakMap<
  string[][],
  Map<string, { phrase: Phrase; word: number }[]>
>();

/** Whether a text holds one of the words of some phrases, that can be too common to be removed. */
export function hasWordOf(text: string, phrases: string[][]): boolean {
  const words = splitWords(text).map(({ word }) => normalize(word));
  const letters = words.join('');

  return phrases.flat().some((phraseWord) => {
    const word = normalize(phraseWord);

    return (
      (word.length >= MIN_PHRASE_LENGTH && words.includes(word)) ||
      (word.length >= MIN_DIGITS && letters.includes(word))
    );
  });
}

/** Removes from a text what it repeats of some phrases, given word by word. */
export function removePhrases(text: string, phrases: string[][]): string {
  const words = splitWords(text);
  const content = createPhrase(words.map(({ word }) => word));
  const index = getIndex(phrases);
  let result = '';
  let position = 0;
  let wordIndex = 0;

  while (wordIndex < words.length) {
    const start = content.starts[wordIndex];
    const length = Math.max(
      0,
      ...(index.get(content.letters[start]) ?? []).map(({ phrase, word }) =>
        countRepeated(content, start, phrase, word),
      ),
    );

    if (length === 0) {
      wordIndex++;
      continue;
    }
    result += text.slice(position, words[wordIndex].index) + ELLIPSIS;

    while (content.starts[wordIndex] < start + length) {
      wordIndex++;
    }
    const { index: lastStart, word: lastWord } = words[wordIndex - 1];
    position = lastStart + lastWord.length;
  }
  return result + text.slice(position);
}

/** Number of letters of a text, from the start of a word, that are a part of a phrase. */
function countRepeated(
  content: Phrase,
  start: number,
  phrase: Phrase,
  word: number,
): number {
  const phraseStart = phrase.starts[word];
  const ends: number[] = [];
  let length = 0;

  while (
    start + length < content.letters.length &&
    content.letters[start + length] === phrase.letters[phraseStart + length]
  ) {
    length++;

    if (
      content.ends.has(start + length) &&
      phrase.ends.has(phraseStart + length)
    ) {
      ends.push(length);
    }
  }
  return (
    ends.findLast((end) => {
      const lastWord = phrase.starts.findLastIndex(
        (wordStart) => wordStart < phraseStart + end,
      );
      const words = phrase.words.slice(word, lastWord + 1);

      return isTelling(words, words.length === phrase.words.length);
    }) ?? 0
  );
}

function createPhrase(words: string[]): Phrase {
  const ends = new Set<number>();
  const starts: number[] = [];
  let letters = '';

  for (const word of words) {
    starts.push(letters.length);
    letters += normalize(word);
    ends.add(letters.length);
  }
  return { ends, letters, starts, words };
}

/** The words of the phrases, by first letter. */
function getIndex(
  phrases: string[][],
): Map<string, { phrase: Phrase; word: number }[]> {
  const index =
    indexes.get(phrases) ??
    Map.groupBy(
      phrases.flatMap((words) => {
        const phrase = createPhrase(words);
        return words.map((_, word) => ({ phrase, word }));
      }),
      ({ phrase, word }) => phrase.letters[phrase.starts[word]],
    );

  indexes.set(phrases, index);
  return index;
}

/** Whether a part of a phrase says something of it, and is not only made of usual words. */
function isTelling(words: string[], isWhole: boolean): boolean {
  const characters = Array.from(words.join(''));
  const digitCount = characters.filter((character) =>
    /\p{N}/u.test(character),
  ).length;
  const length = characters.reduce(
    (sum, character) =>
      sum + (UNSPACED_LETTER.test(character) ? UNSPACED_LETTER_LENGTH : 1),
    0,
  );

  return (
    digitCount >= MIN_DIGITS ||
    words.some((word) => NAME.test(word)) ||
    (words.length > 1 && words.every((word) => CAPITALIZED.test(word))) ||
    length >= (isWhole ? MIN_PHRASE_LENGTH : MIN_PART_LENGTH)
  );
}

function normalize(word: string): string {
  return word.normalize('NFKC').toLowerCase();
}
