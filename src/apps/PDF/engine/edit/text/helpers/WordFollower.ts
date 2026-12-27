import { type Box, type Point } from '../../../../types/Geometry';
import { type TextLine } from '../../../../types/Text';
import {
  toBox,
  toFrame,
  toFramePoint,
  toPagePoint,
} from '../../../../utils/frames';
import { getFrameCorners, getPointsBox } from '../../../core/geometry';
import { getOwnUnit, getPieceWidth, isBlank } from '../layoutLine';
import { isSpace, type Unit } from '../readLine';
import { type PieceRow } from '../wrapPieces';

/** Something that goes with some words, such as the box of a link or a line under them. */
export type Follower = {
  /** On the page. */
  box: Box;
  /** Along and across the text. */
  corners: [Point, Point];
  /** Of the first and the last letters, in the text of the file. */
  first: number;
  last: number;
  /** Of the file. */
  row: number;
};

/** Gives the new place of a point of a line of the file, as if it only went to another line. */
type Mover = (place: Point, ownRow: number, row: number) => Point;

type PlacedLetter = {
  end: number;
  /** Of the letter that it is or replaces, in the text of the file. */
  index?: number;
  row: number;
  start: number;
};

/** In degrees, from an upright line or from one turned by a quarter. */
const MAX_ANGLE = 0.1;
/** Compared to the one of the line. */
const MAX_HEIGHT = 1.8;
const MAX_DISTANCE = 0.6;
/** In points. */
const MIN_SHIFT = 0.01;

/** Takes to their new places the things that go with the words of a text. */
export class WordFollower {
  private readonly indexes: Map<Unit, number>;

  private readonly units: Unit[];

  constructor(
    /** Places are the ones along and across it, from its corner. */
    private readonly line: TextLine,
    private readonly rows: { line: TextLine; units: Unit[] }[],
  ) {
    this.units = rows.flatMap(({ units }) => units);
    this.indexes = new Map(this.units.map((unit, index) => [unit, index]));
  }

  /** Nothing if the box does not go with words of a single line. */
  attach(box: Box): Follower | undefined {
    const { indexes, line, rows } = this;
    const corners = getFrameCorners(toFrame(box)).map((corner) =>
      toFramePoint(line, corner),
    );
    const { height, width, x, y } = getPointsBox(corners);
    const distances = rows.map((row) =>
      Math.abs(
        toFramePoint(line, row.line).y + row.line.height / 2 - y - height / 2,
      ),
    );
    const row = distances.indexOf(Math.min(...distances));
    const { line: ownLine, units } = rows[row];
    const letters = units.filter((unit) => {
      const middle = unit.start + unit.width / 2;
      return !isSpace(unit) && middle > x && middle < x + width;
    });

    return letters.length > 0 &&
      Math.abs((line.angle / 90 - Math.round(line.angle / 90)) * 90) <
        MAX_ANGLE &&
      height < ownLine.height * MAX_HEIGHT &&
      distances[row] < ownLine.height * MAX_DISTANCE
      ? {
          box,
          corners: [
            { x, y },
            { x: x + width, y: y + height },
          ],
          first: indexes.get(letters[0])!,
          last: indexes.get(letters[letters.length - 1])!,
          row,
        }
      : undefined;
  }

  /** On the page, one for each line that the words are on, the ones of a line that does not change being the same. */
  follow(followers: Follower[], rows: PieceRow[], move: Mover): Box[][] {
    const letters = rows.flatMap(({ index: row, pieces, starts }) =>
      pieces.flatMap((piece, order): PlacedLetter[] => {
        const unit = getOwnUnit(piece);

        return isBlank(piece)
          ? []
          : [
              {
                end: starts[order] + getPieceWidth(piece),
                index: unit && this.indexes.get(unit),
                row,
                start: starts[order],
              },
            ];
      }),
    );

    return followers.map((follower) =>
      this.getBoxes(follower, getFollowedLetters(letters, follower), move),
    );
  }

  /** How far it goes on both sides of its words, in points. */
  getExcess({ corners: [from, to], first, last }: Follower): number {
    const { units } = this;

    return Math.max(
      units[first].start - from.x,
      to.x - units[last].start - units[last].width,
    );
  }

  private getBoxes(
    { box, corners, first, last, row: ownRow }: Follower,
    letters: PlacedLetter[],
    move: Mover,
  ): Box[] {
    const { line, units } = this;
    const [topLeft, bottomRight] = corners;
    const before = topLeft.x - units[first].start;
    const after = bottomRight.x - units[last].start - units[last].width;

    return [...new Set(letters.map(({ row }) => row))].map((row) => {
      const rowLetters = letters.filter((letter) => letter.row === row);
      const [from, to] = [
        { x: rowLetters[0].start + before, y: topLeft.y },
        { x: rowLetters[rowLetters.length - 1].end + after, y: bottomRight.y },
      ].map((place) => move(place, ownRow, row));
      const isSame =
        Math.hypot(from.x - topLeft.x, from.y - topLeft.y) < MIN_SHIFT &&
        Math.hypot(to.x - bottomRight.x, to.y - bottomRight.y) < MIN_SHIFT;

      return isSame
        ? box
        : toBox(toPagePoint(line, from), toPagePoint(line, to));
    });
  }
}

/** Those that are left, with what is typed between them or instead of them. */
function getFollowedLetters(
  letters: PlacedLetter[],
  { first, last }: Follower,
): PlacedLetter[] {
  const isFollowed = ({ index }: PlacedLetter) =>
    index !== undefined && index >= first && index <= last;
  const isBefore = ({ index }: PlacedLetter) =>
    index !== undefined && index < first;
  const next = letters.findIndex(
    ({ index }) => index !== undefined && index > last,
  );

  return letters.some(isFollowed)
    ? letters.slice(
        letters.findIndex(isFollowed),
        letters.findLastIndex(isFollowed) + 1,
      )
    : letters.slice(
        letters.findLastIndex(isBefore) + 1,
        next === -1 ? undefined : next,
      );
}
