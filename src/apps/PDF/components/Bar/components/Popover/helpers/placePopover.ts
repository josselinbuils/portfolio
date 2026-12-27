export type Area = { height: number; left: number; top: number; width: number };

type Place = Pick<Area, 'left' | 'top'>;

type PopoverPlaces = {
  /** What it belongs to. */
  anchor: Area;
  /** What it should not hide. */
  avoided: Area | undefined;
  /** Where it is now, if it was already there. */
  current: Place | undefined;
  /** Which side of the anchor it follows. */
  side: 'left' | 'right';
  size: Pick<Area, 'height' | 'width'>;
  viewport: Pick<Area, 'height' | 'width'>;
};

const GAP = 9;
/** Around what is avoided, and to the sides of the screen. */
const MARGIN = 8;

/** Under its anchor, unless it would hide something: it is then beside it, or below. */
export function placePopover({
  anchor,
  avoided,
  current,
  side,
  size,
  viewport,
}: PopoverPlaces): Place {
  const keepInside = ({ left, top }: Place): Place => ({
    left: Math.max(
      Math.min(left, viewport.width - size.width - MARGIN),
      MARGIN,
    ),
    top: Math.max(
      Math.min(top, viewport.height - size.height - MARGIN),
      MARGIN,
    ),
  });
  const usual = keepInside({
    left:
      side === 'left' ? anchor.left : anchor.left + anchor.width - size.width,
    top: anchor.top + anchor.height + GAP,
  });

  if (!avoided) {
    return current ? keepInside(current) : usual;
  }
  const besides = [
    { left: avoided.left - size.width - MARGIN, top: usual.top },
    { left: avoided.left + avoided.width + MARGIN, top: usual.top },
  ].toSorted(
    (a, b) => Math.abs(a.left - usual.left) - Math.abs(b.left - usual.left),
  );
  const places = [
    ...(current ? [current] : []),
    usual,
    ...besides,
    { left: usual.left, top: avoided.top + avoided.height + MARGIN },
  ];

  return (
    places.find((place) => {
      const { left, top } = keepInside(place);

      return (
        left === place.left &&
        top === place.top &&
        !areOver({ ...place, ...size }, avoided)
      );
    }) ?? usual
  );
}

function areOver(a: Area, b: Area): boolean {
  return (
    a.left < b.left + b.width &&
    b.left < a.left + a.width &&
    a.top < b.top + b.height &&
    b.top < a.top + a.height
  );
}
