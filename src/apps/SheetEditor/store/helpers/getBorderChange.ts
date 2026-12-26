import { type Border, type CellStyle } from '../../types/CellStyle';
import { type Sides } from '../utils/styles';

export type BorderKind =
  'all' | 'bottom' | 'left' | 'none' | 'outline' | 'right' | 'top';

/** Borders of a cell of a range, from the sides of the range that it touches. */
export function getBorderChange(
  kind: BorderKind,
  border: Border,
  { isBottom, isLeft, isRight, isTop }: Sides,
): Partial<CellStyle> {
  if (kind === 'all' || kind === 'none') {
    const side = kind === 'all' ? border : undefined;

    return {
      borderBottom: side,
      borderLeft: side,
      borderRight: side,
      borderTop: side,
    };
  }
  const isOutline = kind === 'outline';

  return {
    ...(isBottom &&
      (isOutline || kind === 'bottom') && { borderBottom: border }),
    ...(isLeft && (isOutline || kind === 'left') && { borderLeft: border }),
    ...(isRight && (isOutline || kind === 'right') && { borderRight: border }),
    ...(isTop && (isOutline || kind === 'top') && { borderTop: border }),
  };
}
