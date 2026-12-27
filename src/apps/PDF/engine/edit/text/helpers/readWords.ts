import {
  getOwnUnit,
  getPieceWidth,
  getSpacing,
  isBlank,
  type Piece,
} from '../layoutLine';
import { type Unit } from '../readLine';
import { type Wrapping } from '../wrapPieces';

/** Letters that stay together, then the spaces before the next ones. */
export type Word = {
  /** From its start to the one of the next word of the line. */
  advance: number;
  /** Index of the line of the file that ends after it. */
  endedRow?: number;
  /** Width of the spaces, unless they never change. */
  gap: number;
  /** From its start to each piece. */
  offsets: number[];
  pieces: Piece[];
  /** Without the spaces. */
  width: number;
};

/** The words of a paragraph, those that a line of the file cuts counting as two. */
export function readWords(
  pieces: Piece[],
  { alignment, hasMarker, rowEnds, rows, spaceWidth }: Wrapping,
): Word[] {
  const nextUnits = new Map(
    rows.flatMap(({ units }) =>
      units.slice(1).map((unit, index) => [units[index], unit]),
    ),
  );
  const endedRows = new Map(
    rows
      .slice(0, -1)
      .map(({ units }, index) => [units[units.length - 1], index]),
  );
  const words: Word[] = [];
  /** The space after a bullet or a number. */
  const isMarkerSpace = (unit: Unit) =>
    hasMarker && words.length === 0 && rows[0].units.includes(unit);
  const getGap = (piece: Piece) => {
    const unit = getUnit(piece);
    const next = unit && nextUnits.get(unit);
    const isUsual = !rowEnds && alignment === 'justify';

    return next && (!isUsual || isMarkerSpace(unit))
      ? next.start - unit.start
      : spaceWidth;
  };
  const getDistance = (previous: Piece, piece: Piece) => {
    const [previousUnit, unit] = [previous, piece].map(getUnit);

    return previousUnit && unit && nextUnits.get(previousUnit) === unit
      ? unit.start - previousUnit.start
      : getPieceWidth(previous) + getSpacing(previous, piece);
  };
  let word: undefined | Word;

  for (const piece of pieces) {
    const previous = word?.pieces.at(-1);
    const unit = getOwnUnit(piece);

    if (word && previous && !isBlank(previous)) {
      word.advance = word.offsets.at(-1)! + getDistance(previous, piece);
      const previousUnit = getOwnUnit(previous);
      const endedRow = previousUnit && endedRows.get(previousUnit);

      if (endedRow !== undefined && unit === rows[endedRow + 1].units[0]) {
        word.endedRow = endedRow;
        word = undefined;
      }
    } else if (previous && !isBlank(piece)) {
      word = undefined;
    }
    if (!word) {
      word = { advance: 0, gap: 0, offsets: [], pieces: [], width: 0 };
      words.push(word);
    }
    word.offsets.push(word.advance);
    word.pieces.push(piece);

    if (isBlank(piece)) {
      const gap = getGap(piece);

      word.advance += gap;
      word.gap += unit && isMarkerSpace(unit) ? 0 : gap;
      word.endedRow ??= unit && endedRows.get(unit);
    } else {
      word.width = word.advance + getPieceWidth(piece);
    }
  }
  return words;
}

function getUnit(piece: Piece): undefined | Unit {
  return piece.type === 'kept' ? piece.unit : undefined;
}
