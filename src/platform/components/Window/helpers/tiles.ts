/** Part of the screen that a window fills. */
export type Tile = 'full' | 'left' | 'right';

/** In percentages, so that the windows follow the size of the browser. */
export const TILE_STYLES = {
  full: { height: '100%', left: '0%', top: '0%', width: '100%' },
  left: { height: '100%', left: '0%', top: '0%', width: '50%' },
  right: { height: '100%', left: '50%', top: '0%', width: '50%' },
} satisfies Record<Tile, Partial<CSSStyleDeclaration>>;

const SIDE_WIDTH = 10;

/** Tile of a window dropped at a position, given the area of the windows. */
export function getTileAt(
  { clientX, clientY }: { clientX: number; clientY: number },
  area: { left: number; right: number; top: number },
): Tile | undefined {
  // Not before the edge, as windows also move along the top
  if (clientY <= area.top) {
    return 'full';
  }
  if (clientX <= area.left + SIDE_WIDTH) {
    return 'left';
  }
  if (clientX >= area.right - SIDE_WIDTH) {
    return 'right';
  }
}
