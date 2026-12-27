import { useEffect, useState } from 'preact/hooks';

import { MOBILE_BREAKPOINT_PX } from '@/platform/constants';

/** Same as in the styles of the task bar. */
const ROW_QUERY = `(max-width: ${MOBILE_BREAKPOINT_PX}px) and (not ((min-width: 600px) and (max-height: 500px)))`;

export function useTaskBarOrientation(): 'horizontal' | 'vertical' {
  // The pages are rendered without knowing the screen
  const [isRow, setIsRow] = useState(false);

  useEffect(() => {
    const query = matchMedia(ROW_QUERY);
    const update = () => setIsRow(query.matches);

    update();
    query.addEventListener('change', update);

    return () => query.removeEventListener('change', update);
  }, []);

  return isRow ? 'horizontal' : 'vertical';
}
