import {
  type FeatureOf,
  type ScrewHead,
  type ThreadSize,
} from '../../types/Feature';
import {
  type FastenerPart,
  FASTENERS,
  getHeadSizes,
  getLengths,
  getScrewPitch,
} from '../fasteners';
import { cross, dot, subtract } from '../plane';
import { type HoleView, type ThreadFit } from './fitThread';
import {
  findConeSeat,
  findObstacles,
  findSeat,
  getCornerWidth,
  reverse,
  type Section,
  type Triangle,
} from './obstacles';

export type PartsPlan = {
  canHaveNut: boolean;
  canHaveWasher: boolean;
  /** Whether the head has the room it needs. */
  hasRoom: boolean;
  head: ScrewHead;
  /** Whether the hole is made for a head on this side, or for a nut on the other one. */
  isMadeFor: boolean;
  length: number;
  parts: PlacedPart[];
  proposedHead: ScrewHead;
  proposedLength: number;
  /** Where the length of the screw starts. */
  seat: number;
  /** What is wrong with the length. */
  warning?: string;
};

/** A part and where it starts along the axis. */
export type PlacedPart = FastenerPart & {
  /** Of a flat side around the axis, in radians. */
  angle?: number;
  position: number;
};

export type ScrewChoices = Pick<
  FeatureOf<'screw'>,
  'hasInsert' | 'hasNut' | 'hasWasher' | 'head' | 'length'
>;

/** Left under the end of a screw in a blind hole. */
const BOTTOM_PLAY = 0.2;
/** Between two parts that are at the same place. */
const TOLERANCE = 0.3;

/** Stacks the parts from the head to the end of the screw. */
export function placeParts(
  { triangles }: HoleView,
  { canHaveInsert, grip: foundGrip, high, low, walls }: ThreadFit,
  thread: ThreadSize,
  choices: ScrewChoices,
): PartsPlan {
  const { diameter, nut, washer } = FASTENERS[thread];
  const pitch = getScrewPitch(thread);
  const mouth = walls[0].start;
  const tip = walls.at(-1)!;
  const hasInsert = canHaveInsert && (choices.hasInsert ?? true);
  const grip = hasInsert
    ? 'insert'
    : foundGrip !== 'insert'
      ? foundGrip
      : 2 * tip.hole.radius < diameter
        ? 'thread'
        : 'none';

  /** Where a round part comes against something, on the side of the head. */
  const seatDisc = (width: number, position: number, height: number) =>
    findSeat(findObstacles(triangles, { width }), position, height);
  /** The same on the side of the end. */
  const seatUnder = (section: Section, position: number, height: number) =>
    -findSeat(reverse(findObstacles(triangles, section)), -position, height);

  // Head
  const cone = getHeadSizes(thread, 'countersunk')!;
  const contact = findConeSeat(triangles, cone.width, [
    mouth - cone.width,
    mouth,
  ]);
  // Something else may be above
  const coneSeat = seatDisc(cone.width, contact, cone.height);
  const isCountersink =
    coneSeat === contact &&
    seatDisc((cone.width + 2 * walls[0].hole.radius) / 2, mouth, 0.1) <
      mouth - TOLERANCE &&
    coneSeat > seatDisc(cone.width + 0.6, mouth, 0.1) - TOLERANCE;
  const proposedHead = isCountersink ? 'countersunk' : 'cap';
  const head =
    choices.head && getHeadSizes(thread, choices.head)
      ? choices.head
      : proposedHead;
  const { height, width } = getHeadSizes(thread, head)!;
  const headWidth = head === 'hex' ? getCornerWidth(width) : width;
  const parts: PlacedPart[] = [];
  let canHaveWasher = false;
  let seat = coneSeat;

  if (head !== 'countersunk') {
    seat = seatDisc(headWidth, mouth, height);
    const washerSeat = seatDisc(washer.width, mouth, washer.height);
    // In a counterbore, there may only be room for the head
    canHaveWasher = washerSeat > seat - TOLERANCE;

    if (canHaveWasher && choices.hasWasher) {
      const position = washerSeat - washer.height;
      parts.push({ kind: 'washer', position, thread });
      seat = seatDisc(headWidth, position, height);
    }
  }
  const top = head === 'countersunk' ? seat : seat - height;
  const isCounterbore =
    seatDisc(headWidth, mouth, height) === mouth &&
    seatDisc(1.6 * headWidth, mouth, 0.1) < mouth - TOLERANCE;

  // Nut
  const angles = getSideAngles(triangles, nut.width);
  const seatNut = (position: number) =>
    angles
      .map((angle) => ({
        angle,
        position: seatUnder({ angle, width: nut.width }, position, nut.height),
      }))
      .reduce((best, item) => (item.position < best.position ? item : best));
  const slot = walls.findIndex((wall, index) => {
    const next = walls.at(index + 1);
    const gap = next?.bodyId === wall.bodyId ? next.start - wall.end : 0;

    return (
      gap > nut.height - 0.05 &&
      gap < 2 * nut.height &&
      seatNut(wall.end).position < wall.end + TOLERANCE
    );
  });
  const end = slot < 0 ? tip.end : walls[slot].end;
  let nutPlace = seatNut(end);
  const isPocket =
    slot >= 0 ||
    (nutPlace.position < end + TOLERANCE &&
      seatUnder({ width: getCornerWidth(nut.width) }, end, nut.height) >
        end + TOLERANCE);
  const washerPlace = seatUnder({ width: washer.width }, end, washer.height);
  const canHaveNutWasher =
    !isPocket && washerPlace < nutPlace.position + TOLERANCE;
  const hasNutWasher = canHaveNutWasher && choices.hasWasher;

  if (hasNutWasher) {
    nutPlace = seatNut(washerPlace + washer.height);
  }
  const nutEnd = nutPlace.position + nut.height;
  const canHaveNut = nutEnd + pitch < high;
  const hasNut = canHaveNut && (choices.hasNut ?? grip === 'none');

  // Length
  const isThrough = high > tip.end + BOTTOM_PLAY;
  const lengths = getLengths(thread, head);
  const longest = lengths.findLast(
    (length) => seat + length <= high - BOTTOM_PLAY + 1e-3,
  );
  const target = hasNut
    ? nutEnd + pitch
    : isThrough && grip === 'none'
      ? tip.end
      : undefined;
  const proposedLength =
    (target === undefined
      ? lengths.findLast(
          (length) =>
            seat + length <= Math.min(tip.end, high - BOTTOM_PLAY) + 1e-3,
        )
      : (lengths.find(
          (length) =>
            length >= target - seat - 1e-3 && length <= (longest ?? 0),
        ) ?? longest)) ?? lengths[0];
  const length =
    choices.length !== undefined && lengths.includes(choices.length)
      ? choices.length
      : proposedLength;
  const screwEnd = seat + length;

  parts.unshift({ head, kind: 'screw', length, position: seat, thread });

  if (hasNut) {
    if (hasNutWasher) {
      parts.push({ kind: 'washer', position: washerPlace, thread });
    }
    parts.push({ ...nutPlace, kind: 'nut', thread });
  }
  if (hasInsert) {
    parts.push({
      kind: 'insert',
      position: tip.start,
      thread,
      width: 2 * tip.hole.radius,
    });
  }

  return {
    canHaveNut,
    canHaveWasher: canHaveWasher || (hasNut && canHaveNutWasher),
    hasRoom: top > low - TOLERANCE,
    head,
    isMadeFor: isCounterbore || isCountersink || isPocket,
    length,
    parts,
    proposedHead,
    proposedLength,
    seat,
    warning: getWarning(),
  };

  function getWarning(): string | undefined {
    if (screwEnd > high + 1e-3) {
      return 'The screw is too long: it touches the bottom of the hole.';
    }
    if (hasNut) {
      return screwEnd < nutEnd
        ? 'The screw is too short: it does not go through the nut.'
        : undefined;
    }
    if (grip === 'none') {
      if (!canHaveNut) {
        return 'This hole is too large to hold the screw.';
      }
      return isThrough && screwEnd < tip.end - 1e-3
        ? 'The screw is too short: it does not go through the hole.'
        : undefined;
    }
    const depth = Math.max(screwEnd - tip.start, 0);

    return depth < diameter
      ? `The screw is too short: only ${depth.toFixed(1)} mm of it holds.`
      : undefined;
  }
}

/** Of the flat sides that a nut can go along, such as the ones of its pocket. */
function getSideAngles(triangles: Triangle[], width: number): number[] {
  const angles = triangles.flatMap(({ corners: [a, b, c], far, near }) => {
    // The facets of a round hole are narrow
    if (near < width / 2 - 0.1 || near > width || far < 1.05 * near) {
      return [];
    }
    const normal = cross(subtract(b, a), subtract(c, a));
    const size = Math.hypot(...normal);
    const distance = Math.abs(dot(a, normal)) / size;

    return Math.abs(normal[2]) < 1e-3 * size &&
      Math.abs(distance - width / 2 - 0.25) < 0.35
      ? // The same sides again after a sixth of a turn
        [Math.atan2(normal[1], normal[0]) % (Math.PI / 3)]
      : [];
  });

  return [...new Set([0, ...angles].map((angle) => Number(angle.toFixed(3))))];
}
