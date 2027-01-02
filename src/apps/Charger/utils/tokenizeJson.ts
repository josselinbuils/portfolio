type JsonToken = { offset: number; text: string; type?: string };

const TOKENS =
  /(?<property>"(?:\\.|[^"\\])*"(?=:))|(?<string>"(?:\\.|[^"\\])*")|(?<number>-?\d[\d.e+-]*)|(?<keyword>true|false|null)|(?<punctuation>[{}[\],:]+)|\s+/g;

/** Cuts the indented JSON of a value into parts to color, which give all of it once together. */
export function tokenizeJson(value: unknown): JsonToken[] {
  return [...JSON.stringify(value, undefined, 2).matchAll(TOKENS)].map(
    ({ 0: text, groups = {}, index }) => ({
      offset: index,
      text,
      type: Object.keys(groups).find((type) => groups[type]),
    }),
  );
}
