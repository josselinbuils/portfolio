import { type TextLine } from '../../../types/Text';
import { type PageObjectHandle } from '../../core/handles';
import { cutText } from './cutText';
import { getLineIds } from './getLineIds';
import { takeOutOfForms } from './helpers/takeOutOfForms';
import { type FormChild, type PageContent } from './PageContent';
import { type PageText } from './readPageText';

/** Objects that hold nothing else than some lines. */
export type SeparatedLines = {
  /** All those of the page, that it has to draw for the lines to be separated. */
  objects: PageObjectHandle[];
  /** Of each line, in the order of the page. */
  parts: Map<TextLine, TextPart[]>;
};

export type TextPart = {
  /** Of codes. */
  count: number;
  /** Index of its first code in the object that it comes from. */
  firstIndex: number;
  object: PageObjectHandle;
  /** The one that `PageText` knows. */
  source: PageObjectHandle;
};

type Run = {
  end: number;
  line: TextLine | undefined;
  start: number;
};

/**
 * Cuts the objects that hold other lines too, and takes the ones that the forms
 * draw out of them. The page does not change: it has to draw `objects` instead
 * of its own, which looks the same.
 */
export function separateLines(
  content: PageContent,
  text: PageText,
  lines: TextLine[],
): SeparatedLines {
  const sources = new Set(
    lines.flatMap(
      (line) =>
        text.glyphs.get(line)?.flatMap((glyph) => glyph?.object ?? []) ?? [],
    ),
  );
  const ids = getLineIds(content, text);
  const formChildren = content.readFormChildren();
  const takenChildren = new Map<PageObjectHandle, FormChild>();

  for (const source of sources) {
    const child = formChildren.get(source);

    if (child) {
      takenChildren.set(source, child);
    }
  }
  const { forms, taken } = takeOutOfForms(content, takenChildren);
  const parts = new Map<TextLine, TextPart[]>(lines.map((line) => [line, []]));
  const pieces = new Map<PageObjectHandle, PageObjectHandle[]>();
  const seenLines = new Set<TextLine>();

  for (const source of sources) {
    const object = taken.get(source) ?? source;
    const runs = getRuns(text, source);
    const objects =
      runs.length > 1
        ? runs.map((run) => cutText(content, text, source, run, object))
        : [object];

    runs.forEach(({ end, line, start }, index) => {
      if (runs.length > 1 || object !== source) {
        const id = line && !seenLines.has(line) && ids.get(line);

        content.setId(
          objects[index],
          id && text.glyphs.get(line)?.find(Boolean)?.object === source
            ? id
            : `${content.getId(source)}${index > 0 ? `-${index}` : ''}`,
        );
      }
      if (line) {
        seenLines.add(line);
        parts.get(line)?.push({
          count: end - start,
          firstIndex: start,
          object: objects[index],
          source,
        });
      }
    });
    pieces.set(object, objects);
  }

  return {
    objects: content
      .readObjects()
      .flatMap((object) => forms.get(object) ?? [object])
      .flatMap((object) => pieces.get(object) ?? [object]),
    parts,
  };
}

/** The parts of an object that belong to each line, a glyph that is not read going with the previous one. */
function getRuns(
  { glyphs, objects }: PageText,
  object: PageObjectHandle,
): Run[] {
  const owners = new Map<number, TextLine>();
  const runs: Run[] = [];

  for (const [line, places] of glyphs) {
    places.forEach((place) => {
      if (place?.object === object) {
        owners.set(place.index, line);
      }
    });
  }
  objects.get(object)?.codes.forEach((_, index) => {
    const line = owners.get(index);
    const run = runs.at(-1);

    if (!run || (line && run.line && line !== run.line)) {
      runs.push({ end: index + 1, line, start: index });
    } else {
      run.end = index + 1;
      run.line ??= line;
    }
  });
  return runs;
}
