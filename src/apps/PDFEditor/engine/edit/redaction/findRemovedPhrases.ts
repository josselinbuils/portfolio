import { type Box } from '../../../types/Geometry';
import { type TextLine } from '../../../types/Text';
import { getLettersFrame } from '../../../utils/getLettersFrame';
import { getFrameBox } from '../../core/geometry';
import { areTouching } from './areTouching';
import { splitWords } from './splitWords';

/** The words that some areas remove whole, those that follow each other together. */
export function findRemovedPhrases(
  lines: TextLine[],
  areas: Box[],
): string[][] {
  const phrases: string[][] = [[]];

  for (const line of lines) {
    const text = line.letters.map((letter) => letter.text).join('');
    // A letter can be several characters
    const letterIndexes = line.letters.flatMap((letter, index) =>
      Array.from({ length: letter.text.length }, () => index),
    );

    for (const { index, word } of splitWords(text)) {
      const indexes = new Set(letterIndexes.slice(index, index + word.length));
      const isRemoved = [...indexes].every((letterIndex) => {
        const box = getFrameBox(
          getLettersFrame(line, letterIndex, letterIndex),
        );
        return areas.some((area) => areTouching(area, box));
      });

      if (isRemoved) {
        phrases.at(-1)?.push(word);
      } else {
        phrases.push([]);
      }
    }
  }
  return phrases.filter((phrase) => phrase.length > 0);
}
