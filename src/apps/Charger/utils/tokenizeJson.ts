import Prism from 'prismjs';
import 'prismjs/components/prism-json.min';

type JsonToken = { offset: number; text: string; type?: string };

/** Cuts the indented JSON of a value into parts to color, which give all of it once together. */
export function tokenizeJson(value: unknown): JsonToken[] {
  const code = JSON.stringify(value, undefined, 2);
  const tokens: JsonToken[] = [];
  let offset = 0;

  for (const token of Prism.tokenize(code, Prism.languages.json)) {
    const end = offset + token.length;

    tokens.push({
      offset,
      text: code.slice(offset, end),
      ...(typeof token !== 'string' && { type: token.type }),
    });
    offset = end;
  }
  return tokens;
}
