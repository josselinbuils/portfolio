import { getMedian } from './helpers/getMedian';
import { isSpace, type Look, type Unit } from './readLine';

/** A letter of the new text, with what draws it unless it is only a gap. */
export type Piece = TypedPiece | { type: 'kept'; unit: Unit };

export type TypedGlyph = {
  code: number;
  /** Another font than the one of the look, narrowed or widened to match it. */
  fallback?: { font: Look['font']; stretch: number };
};

export type TypedPiece = {
  glyph?: TypedGlyph;
  letter: string;
  look: Look;
  /** The one of the file that it writes in another style. */
  replacedUnit?: Unit;
  type: 'typed';
  width: number;
};

/** Compared to the height of a line, a gap that separates two columns. */
const MIN_COLUMN_GAP = 1;
/** Same, compared to the usual spaces of the line. */
const MIN_COLUMN_SPACES = 2.5;

export function getLook(piece: Piece): Look | undefined {
  return piece.type === 'typed' ? piece.look : piece.unit.glyphs.at(0)?.look;
}

/** The one of the file that the piece is, or that it writes in another style. */
export function getOwnUnit(piece: Piece): undefined | Unit {
  return piece.type === 'typed' ? piece.replacedUnit : piece.unit;
}

export function getPieceWidth(piece: Piece): number {
  return piece.type === 'typed' ? piece.width : piece.unit.width;
}

/** The usual one of a line, or nothing if it has none. */
export function getSpaceWidth(
  units: Unit[],
  height: number,
): number | undefined {
  return getMedian(
    units.flatMap((unit, index) => {
      const next = units.at(index + 1);
      const width = next && next.start - unit.start;

      return isSpace(unit) && width && width <= height * MIN_COLUMN_GAP
        ? [width]
        : [];
    }),
  );
}

/** What is added between two letters, along the line. */
export function getSpacing(previous: Piece, piece: Piece): number {
  if (isBlank(previous) || isBlank(piece)) {
    return 0;
  }
  return getLook(previous)?.spacing ?? 0;
}

export function isBlank(piece: Piece): boolean {
  return piece.type === 'typed'
    ? piece.letter.trim() === ''
    : isSpace(piece.unit);
}

/**
 * Gives its place along the line to each piece of the new text. The kept ones
 * that follow each other stay at the same distance, and those after a large gap,
 * as between two columns, only move when there is no room left.
 */
export function layoutLine(
  units: Unit[],
  pieces: Piece[],
  height: number,
  spaceWidth: number,
): number[] {
  const columnGap = Math.max(
    height * MIN_COLUMN_GAP,
    spaceWidth * MIN_COLUMN_SPACES,
  );
  const indexes = new Map(units.map((unit, index) => [unit, index]));
  const columnStarts = new Set(
    units.filter((unit, index) => {
      const previous = units
        .slice(0, index)
        .findLast((other) => !isSpace(other));

      return (
        !isSpace(unit) &&
        previous &&
        unit.start - previous.start - previous.width > columnGap
      );
    }),
  );
  const getAdvance = (piece: Piece): number => {
    if (piece.type === 'typed') {
      return piece.width;
    }
    const { unit } = piece;
    const next = units.at(indexes.get(unit)! + 1);

    if (!isSpace(unit)) {
      return unit.width;
    }
    return next && !columnStarts.has(next)
      ? next.start - unit.start
      : spaceWidth;
  };
  const starts: number[] = [];
  let end = 0;

  pieces.forEach((piece, index) => {
    const previous = pieces.at(index - 1);
    let start = units.at(0)?.start ?? 0;

    if (index > 0 && previous) {
      const isNext =
        previous.type === 'kept' &&
        piece.type === 'kept' &&
        indexes.get(piece.unit) === indexes.get(previous.unit)! + 1;

      if (piece.type === 'kept' && columnStarts.has(piece.unit)) {
        start = Math.max(piece.unit.start, end + spaceWidth);
      } else if (isNext) {
        start = starts[index - 1] + piece.unit.start - previous.unit.start;
      } else {
        start =
          starts[index - 1] +
          getAdvance(previous) +
          getSpacing(previous, piece);
      }
    }
    starts.push(start);

    if (!isBlank(piece)) {
      end = start + getAdvance(piece);
    }
  });
  return starts;
}
