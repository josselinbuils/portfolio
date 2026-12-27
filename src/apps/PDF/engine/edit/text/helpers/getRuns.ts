import { type Piece, type TypedGlyph } from '../layoutLine';
import { type Look } from '../readLine';

/** Glyphs that a single object can draw. */
export type Run = {
  fallback: TypedGlyph['fallback'];
  /** `position` is in the space of the look, `index` for the glyphs that it already has there. */
  glyphs: { code: number; index?: number; position: number }[];
  look: Look;
};

/** In the space of the text, compared to the size of the letters. */
const MAX_SHIFT = 1e-3;

/** Cuts a line in objects, from the place of each of its pieces. */
export function getRuns(pieces: Piece[], starts: number[]): Run[] {
  const runs: Run[] = [];
  const add = (
    look: Look,
    fallback: TypedGlyph['fallback'],
    glyph: Run['glyphs'][number],
  ) => {
    const run = runs.at(-1);

    if (run?.look === look && run.fallback?.font === fallback?.font) {
      run.glyphs.push(glyph);
    } else {
      runs.push({ fallback, glyphs: [glyph], look });
    }
  };

  pieces.forEach((piece, pieceIndex) => {
    const start = starts[pieceIndex];

    if (piece.type === 'kept') {
      const { glyphs, start: previousStart } = piece.unit;

      glyphs.forEach(({ code, index, look, position }) => {
        const shift = (start - previousStart) / look.scale;

        add(look, undefined, {
          code,
          index: Math.abs(shift) < MAX_SHIFT * look.size ? index : undefined,
          position: position + shift,
        });
      });
    } else if (piece.glyph) {
      const { glyph, look } = piece;

      add(look, glyph.fallback, {
        code: glyph.code,
        position: (start - look.start) / look.scale,
      });
    }
  });
  return runs;
}
