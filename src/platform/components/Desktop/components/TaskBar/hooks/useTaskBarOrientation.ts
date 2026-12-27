import { MOBILE_BREAKPOINT_PX } from '@/platform/constants';
import { useMediaQuery } from '@/platform/hooks/useMediaQuery';

/** Same as in the styles of the task bar. */
const ROW_QUERY = `(max-width: ${MOBILE_BREAKPOINT_PX}px) and (not ((min-width: 600px) and (max-height: 500px)))`;

export function useTaskBarOrientation(): 'horizontal' | 'vertical' {
  return useMediaQuery(ROW_QUERY) ? 'horizontal' : 'vertical';
}
